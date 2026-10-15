const MAX_SURFACES = 8;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function computeCoverUv(imageWidth, imageHeight, viewportWidth, viewportHeight) {
  if (imageWidth <= 0 || imageHeight <= 0 || viewportWidth <= 0 || viewportHeight <= 0) {
    return { offsetX: 0, offsetY: 0, scaleX: 1, scaleY: 1 };
  }

  const imageAspect = imageWidth / imageHeight;
  const viewportAspect = viewportWidth / viewportHeight;
  if (imageAspect > viewportAspect) {
    const scaleX = viewportAspect / imageAspect;
    return { offsetX: (1 - scaleX) / 2, offsetY: 0, scaleX, scaleY: 1 };
  }

  const scaleY = imageAspect / viewportAspect;
  return { offsetX: 0, offsetY: (1 - scaleY) / 2, scaleX: 1, scaleY };
}

export function normalizeSurfaceRect(rect, viewportWidth, viewportHeight) {
  const width = Math.max(1, viewportWidth);
  const height = Math.max(1, viewportHeight);
  return {
    x: rect.left / width,
    y: (height - rect.bottom) / height,
    width: rect.width / width,
    height: rect.height / height,
  };
}

export function isDashboardPanelVisible(panelSection, activeSection, isMobile) {
  return !isMobile || panelSection === activeSection;
}

export function classifySurfaceTone(samples, previousTone = '') {
  if (!samples.length) {
    return { tone: previousTone || 'dark', red: 210, green: 220, blue: 228, luminance: 0, variance: 0, scrim: 0.16 };
  }

  const totals = samples.reduce((result, color) => {
    result.red += color.red;
    result.green += color.green;
    result.blue += color.blue;
    return result;
  }, { red: 0, green: 0, blue: 0 });
  const red = totals.red / samples.length;
  const green = totals.green / samples.length;
  const blue = totals.blue / samples.length;
  const luminances = samples.map((color) => color.red * 0.2126 + color.green * 0.7152 + color.blue * 0.0722);
  const luminance = luminances.reduce((sum, value) => sum + value, 0) / luminances.length;
  const variance = Math.sqrt(luminances.reduce((sum, value) => sum + ((value - luminance) ** 2), 0) / luminances.length);
  const threshold = 148;
  const keepPrevious = previousTone && Math.abs(luminance - threshold) < 12;
  const tone = keepPrevious ? previousTone : (luminance >= threshold ? 'light' : 'dark');
  const scrim = clamp(0.1 + variance / 260 + (tone === 'dark' ? 0.08 : 0), 0.1, 0.38);

  return {
    tone,
    red: Math.round(red),
    green: Math.round(green),
    blue: Math.round(blue),
    luminance,
    variance,
    scrim,
  };
}

/**
 * Optical presets modelled on Apple's Liquid Glass, following the parameter set
 * the `apple-liquid-glass-webgl` reference material uses (MIT).
 *
 * The important part is what is *absent*: the default material is clear, not
 * frosted. `blur` is deliberately small, saturation is left almost untouched and
 * there is no brightness lift — heavy blur plus a vibrancy boost is what turns
 * glass into a milky panel. The material reads as glass because of the edge:
 * `edgeReach` pulls the surrounding backdrop around the rim, `edgeWidth` sets how
 * far that capture band extends, and the shader draws a dark contrast hairline
 * plus an adaptive reflection probe on the contour.
 *
 * `edgeReach` and `edgeWidth` are fractions of the element's short side, so the
 * material stays consistent at any size.
 */
const MATERIALS = {
  regular: {
    edgeReach: 0.14, edgeWidth: 0.21, refraction: 84, dispersion: 2,
    blur: 5, tint: 0.1, rim: 1, highlight: 1,
  },
  clear: {
    edgeReach: 0.14, edgeWidth: 0.21, refraction: 84, dispersion: 2,
    blur: 0, tint: 0.02, rim: 1, highlight: 1,
  },
  prominent: {
    edgeReach: 0.16, edgeWidth: 0.23, refraction: 90, dispersion: 2.2,
    blur: 6, tint: 0.13, rim: 1.05, highlight: 1.05,
  },
  expansive: {
    edgeReach: 0.18, edgeWidth: 0.25, refraction: 96, dispersion: 2.4,
    blur: 7, tint: 0.15, rim: 1.1, highlight: 1.1,
  },
  compact: {
    edgeReach: 0.12, edgeWidth: 0.2, refraction: 74, dispersion: 1.8,
    blur: 4, tint: 0.08, rim: 0.95, highlight: 0.95,
  },
};

const DEFAULT_MATERIAL = MATERIALS.regular;

function resolveMaterial(element) {
  const name = element.dataset.liquidMaterial || element.dataset.liquidVariant || 'regular';
  return MATERIALS[name] || DEFAULT_MATERIAL;
}

function parseGlint(value, rect) {
  if (!value) return [-1, -1];
  const parts = value.split(',').map((part) => Number.parseFloat(part));
  if (parts.length < 2 || parts.some((part) => !Number.isFinite(part))) return [-1, -1];
  return [rect.left + parts[0], rect.top + parts[1]];
}

const vertexSource = `#version 300 es
void main() {
  vec2 positions[3] = vec2[3](
    vec2(-1.0, -1.0),
    vec2(3.0, -1.0),
    vec2(-1.0, 3.0)
  );
  gl_Position = vec4(positions[gl_VertexID], 0.0, 1.0);
}`;

const fragmentSource = `#version 300 es
precision highp float;

#define MAX_SURFACES 8

uniform sampler2D uTextureFrom;
uniform sampler2D uTextureTo;
uniform vec4 uFromUv;
uniform vec4 uToUv;
uniform float uMix;
uniform vec2 uViewport;
uniform float uDpr;
uniform float uLodScale;
uniform vec2 uLight;
uniform int uSurfaceCount;
uniform vec4 uRects[MAX_SURFACES];
uniform float uRadii[MAX_SURFACES];
// x: edge reach, y: edge width, z: refraction, w: dispersion
uniform vec4 uOptics[MAX_SURFACES];
// x: pre-blur radius (CSS px), y: tint amount, z: tint is light, w: rim scale
uniform vec4 uLook[MAX_SURFACES];
// xyz: unused, w: highlight scale
uniform vec4 uTint[MAX_SURFACES];
uniform vec2 uGlint[MAX_SURFACES];
uniform float uPress[MAX_SURFACES];

out vec4 outColor;

// Material calibration, shared by every surface. Tuned so the default reads as
// clear glass: the body veil is a few percent, absorption is a faint cyan
// Beer-Lambert falloff, and the interface is a dark contrast hairline.
const float BODY = 0.72;
const float ABSORPTION = 0.58;
const float ECHO = 0.28;
const float REFLECTION = 0.31;
const float HIGHLIGHT = 0.34;
const float HAIRLINE = 0.92;
const float HAIR_WIDTH = 0.52;
const float RIM = 0.24;
const float CAPTURE_REACH_SCALE = 1.24;
const float PRESS_SQUASH = 0.055;

float roundedBoxSdf(vec2 point, vec4 rect, float radius) {
  vec2 halfSize = rect.zw * 0.5;
  vec2 center = rect.xy + halfSize;
  vec2 q = abs(point - center) - halfSize + vec2(radius);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}

float luminance(vec3 color) { return dot(color, vec3(0.2126, 0.7152, 0.0722)); }

vec3 sampleScene(vec2 screenUv, float lod) {
  vec2 safeUv = clamp(screenUv, vec2(0.0008), vec2(0.9992));
  vec2 fromUv = uFromUv.xy + safeUv * uFromUv.zw;
  vec2 toUv = uToUv.xy + safeUv * uToUv.zw;
  vec3 fromColor = textureLod(uTextureFrom, fromUv, lod).rgb;
  vec3 toColor = textureLod(uTextureTo, toUv, lod).rgb;
  return mix(fromColor, toColor, uMix);
}

// Pre-blurred backdrop: a frosted layer the lens then bends. A zero radius is
// the sharp backdrop, which is the default material.
vec3 softBackdrop(vec2 screenUv, float radius, float footprint) {
  if (radius <= 0.0) return sampleScene(screenUv, footprint);
  float lod = max(log2(max(radius * uLodScale * 0.9, 1e-3)), footprint);
  vec2 offset = vec2(max(radius * 0.42, 0.35)) / uViewport;
  vec2 center = clamp(screenUv, vec2(0.001), vec2(0.999));
  vec3 color = sampleScene(center, lod) * 0.44;
  color += sampleScene(center + vec2(offset.x, 0.0), lod) * 0.14;
  color += sampleScene(center - vec2(offset.x, 0.0), lod) * 0.14;
  color += sampleScene(center + vec2(0.0, offset.y), lod) * 0.14;
  color += sampleScene(center - vec2(0.0, offset.y), lod) * 0.14;
  return color;
}

// Apple's outer interface is a neutral contrast line rather than a copy of the
// wallpaper colour, so the silhouette stays legible over any backdrop. The dark
// end is a deep grey rather than black: a true black hairline reads as an outline
// drawn around the card instead of an edge on the glass itself.
vec3 interfaceColor(vec2 point, vec2 normal, float radius) {
  float probe = max(2.0, radius);
  vec3 outsideColor = softBackdrop((point + normal * 1.8) / uViewport, probe, 0.0);
  vec3 insideColor = softBackdrop((point - normal * 1.8) / uViewport, probe, 0.0);
  float outsideValue = max(outsideColor.r, max(outsideColor.g, outsideColor.b));
  float insideValue = max(insideColor.r, max(insideColor.g, insideColor.b));
  float outsideLight = max(luminance(outsideColor), outsideValue * 0.72);
  float insideLight = max(luminance(insideColor), insideValue * 0.72);
  float interfaceLight = outsideLight * 0.68 + insideLight * 0.32;
  float darkLine = smoothstep(0.40, 0.61, interfaceLight);
  return mix(vec3(0.95, 0.96, 0.98), vec3(0.10, 0.10, 0.12), darkLine);
}

void main() {
  vec2 point = gl_FragCoord.xy / uDpr;

  int chosen = -1;
  float chosenD = 1e6;
  for (int index = 0; index < MAX_SURFACES; index += 1) {
    if (index >= uSurfaceCount) break;
    float distance = roundedBoxSdf(point, uRects[index], uRadii[index]);
    if (distance <= 2.1 && distance < chosenD) {
      chosen = index;
      chosenD = distance;
    }
  }

  if (chosen < 0) {
    outColor = vec4(0.0);
    return;
  }

  vec4 rect = uRects[chosen];
  vec4 optics = uOptics[chosen];
  vec4 look = uLook[chosen];
  float radius = uRadii[chosen];
  float edgeReach = optics.x;
  float edgeWidth = optics.y;
  float refraction = optics.z;
  float dispersion = optics.w;
  float preBlur = look.x;
  float tintAmount = look.y;
  float tintIsLight = look.z;
  float rimScale = look.w;
  float highlightScale = uTint[chosen].w;
  float press = clamp(uPress[chosen], 0.0, 1.0);

  vec2 center = rect.xy + rect.zw * 0.5;
  vec2 halfSize = max(rect.zw * 0.5, vec2(1.0));
  float minHalf = min(halfSize.x, halfSize.y);

  float e = 1.35;
  float distanceX = roundedBoxSdf(point + vec2(e, 0.0), rect, radius) - roundedBoxSdf(point - vec2(e, 0.0), rect, radius);
  float distanceY = roundedBoxSdf(point + vec2(0.0, e), rect, radius) - roundedBoxSdf(point - vec2(0.0, e), rect, radius);
  vec2 normal = normalize(vec2(distanceX, distanceY) + vec2(0.0001));

  float edgeDepth = max(-chosenD, 0.0);
  float depth = clamp(edgeDepth / max(12.0, minHalf * 0.62), 0.0, 1.0);
  float refractionSupport = max(14.0, minHalf * 0.5);
  float edgeCurve = pow(1.0 - smoothstep(0.0, refractionSupport, edgeDepth), 2.2);
  vec2 local = (point - center) / halfSize;

  // The capture band: how far the surrounding backdrop is pulled around the
  // rim. A one-sided exit profile keeps a finite slope at the contour, so a
  // captured line never folds back on itself just before it touches the edge.
  float captureSupport = max(8.0, minHalf * edgeWidth);
  float captureX = clamp(edgeDepth / captureSupport, 0.0, 1.0);
  float captureProfile = pow(1.0 - captureX, 1.64);
  float refractionX = clamp(edgeDepth / refractionSupport, 0.0, 1.0);
  float refractionProfile = pow(1.0 - refractionX, 2.2);
  float captureDistance = edgeReach * minHalf * 2.0 * CAPTURE_REACH_SCALE * captureProfile;
  float shallowRefraction = refraction * refractionProfile * 0.32;

  // Near the contour the shift must follow the silhouette normal, but the SDF
  // normal kinks sharply where a corner arc meets a straight edge, which folds
  // the sample map into a hard crease. Blending toward the shape's overall field
  // direction deeper inside the band leaves a single soft optical fold.
  vec2 opticalNormal = normalize(local + vec2(0.0001));
  vec2 bendNormal = normalize(mix(normal, opticalNormal, smoothstep(0.12, 0.55, captureX)));
  vec2 inward = -bendNormal;
  vec2 lensShift = inward * (shallowRefraction + captureDistance);
  lensShift += -local * (refraction * 0.035) * smoothstep(0.16, 0.92, depth);

  // A held lens presses in: a shallow diverging surface that squashes what is
  // seen through it.
  float pressDepth = clamp(edgeDepth / max(minHalf, 1.0), 0.0, 1.0);
  lensShift *= 1.0 - press * 0.35;
  lensShift += normal * (PRESS_SQUASH * minHalf * press * pressDepth * (1.0 - pressDepth));

  // Chromatic dispersion rides the bend normal and only exists in the optical
  // edge, so the interior stays free of fringing.
  vec2 chromaShift = bendNormal * dispersion * (0.32 + edgeCurve * 0.95);
  vec2 uvR = (point + lensShift * (1.0 + dispersion * 0.009) + chromaShift) / uViewport;
  vec2 uvG = (point + lensShift) / uViewport;
  vec2 uvB = (point + lensShift * (1.0 - dispersion * 0.011) - chromaShift) / uViewport;

  vec3 transmitted = vec3(
    softBackdrop(uvR, preBlur, 0.0).r,
    softBackdrop(uvG, preBlur, 0.0).g,
    softBackdrop(uvB, preBlur, 0.0).b
  );

  // Material body: a coherent light/dark veil, never a per-fragment inversion,
  // which would punch a checkerboard through high-contrast content.
  float transmittedLum = luminance(transmitted);
  vec3 bodyTarget = mix(vec3(0.030, 0.031, 0.038), vec3(0.94, 0.95, 0.97),
                        smoothstep(0.58, 0.82, transmittedLum));
  transmitted = mix(transmitted, bodyTarget, clamp(BODY * (0.034 + edgeCurve * 0.012), 0.0, 0.11));
  transmitted = mix(vec3(luminance(transmitted)), transmitted, 1.0 - BODY * 0.045);

  // Thicker glass absorbs more, with a faint cyan cast.
  float opticalPath = 0.26 + sqrt(depth) * 0.74;
  transmitted *= exp(-vec3(0.018, 0.011, 0.004) * opticalPath * 2.4 * ABSORPTION);

  vec3 tintTarget = mix(vec3(0.055, 0.057, 0.066), vec3(0.975, 0.970, 0.955), clamp(tintIsLight, 0.0, 1.0));
  transmitted = mix(transmitted, tintTarget, tintAmount * (0.88 + depth * 0.12));

  // A crisp silhouette: the coverage ramp is centred on the true outline. An
  // outward-biased fade would make the pane look ~0.7px fat and leave the
  // interface line sitting on a soft edge.
  float mask = 1.0 - smoothstep(-0.6, 0.6, chosenD);
  float thinRim = exp(-pow((chosenD + 0.65) / 1.4, 2.0));
  float innerRim = exp(-pow((chosenD + 6.2) / 3.8, 2.0));
  float fresnel = pow(clamp(edgeCurve, 0.0, 1.0), 0.72);
  vec2 lightDir = normalize(uLight + vec2(0.0001));
  float key = pow(max(dot(normal, lightDir), 0.0), 7.0) * fresnel;
  float opposite = pow(max(dot(normal, -lightDir), 0.0), 5.0) * innerRim;
  vec3 color = transmitted;

  // Rim reflection samples the real environment just outside the contour, so the
  // edge takes on local colour instead of a fixed white glow.
  float rimMix = clamp((thinRim * 0.42 + innerRim * 0.18 + fresnel * 0.1) * RIM * REFLECTION * rimScale, 0.0, 0.72);
  if (rimMix > 0.0005) {
    vec3 reflected = softBackdrop((point + normal * (8.0 + refraction * 0.17)) / uViewport, max(5.2, preBlur), 0.0);
    vec3 adaptiveRim = reflected * 1.45 + vec3(0.06, 0.035, 0.08);
    adaptiveRim = mix(adaptiveRim, vec3(0.96, 0.97, 1.0), 0.24);
    adaptiveRim = mix(adaptiveRim, vec3(0.035, 0.025, 0.045),
                      smoothstep(0.78, 0.98, luminance(reflected)) * 0.48);
    color = mix(color, adaptiveRim, rimMix);
  }

  float glint = 0.0;
  if (uGlint[chosen].x >= 0.0) {
    vec2 delta = (point - uGlint[chosen]) / max(minHalf * 0.9, 24.0);
    glint = exp(-dot(delta, delta)) * fresnel;
  }

  color += vec3(1.0, 0.82, 0.92) * (key + glint * 0.45) * 0.3 * RIM * HIGHLIGHT * rimScale * highlightScale;
  color *= 1.0 - opposite * 0.12 * RIM * rimScale;

  // A faint echo just inside the contour adds the second, softer fold that real
  // glass shows behind the interface line.
  float echoMix = exp(-pow((chosenD + 11.0) / 5.5, 2.0)) * 0.075 * RIM * ECHO * rimScale;
  if (echoMix > 0.0005) {
    vec3 echoColor = softBackdrop((point - normal * 11.0) / uViewport, preBlur, 0.0);
    color = mix(color, echoColor * 1.12, echoMix);
  }

  // The interface: a crisp hairline hugging the contour. It is the card's only
  // border while WebGL owns the material, so it has to read as a real 1px line —
  // a dark contrast line over light backdrops, near-white over dark ones, and
  // replaced by the specular key along the light-facing arc exactly as the
  // native material does.
  //
  // The line is an inset band spanning [outline - lineWidth, outline] rather
  // than a band straddling the outline. A straddling band lands half on each
  // side of the boundary, which anti-aliases a "1px" line across two pixels and
  // renders it as soft grey instead of a line.
  float lineWidth = mix(0.75, 1.5, clamp(HAIR_WIDTH, 0.0, 1.0));
  float strokeDistance = max(-lineWidth - chosenD, chosenD);
  float hairline = 1.0 - smoothstep(-0.3, 0.3, strokeDistance);
  float hairAlpha = clamp(hairline * HAIRLINE * (0.46 + RIM * 0.5) * rimScale, 0.0, 0.94);
  vec3 hairColor = vec3(0.0);
  if (hairAlpha > 0.0) {
    hairColor = interfaceColor(point, normal, preBlur);
    float hairHighlight = clamp(key * HIGHLIGHT * 3.2 * (0.7 + RIM * 0.5), 0.0, 0.98);
    hairColor = mix(hairColor, vec3(0.985, 0.99, 1.0), hairHighlight);
  }

  float alpha = hairAlpha + mask * (1.0 - hairAlpha);
  vec3 premultiplied = hairColor * hairAlpha + clamp(color, 0.0, 1.0) * mask * (1.0 - hairAlpha);
  outColor = vec4(premultiplied / max(alpha, 1e-4), alpha);
}`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function createProgram(gl) {
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program) || 'Unknown shader link error';
    gl.deleteProgram(program);
    throw new Error(message);
  }
  return program;
}

function createTexture(gl) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  // Mipmapped so the frost costs one trilinear fetch instead of many taps.
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
  return texture;
}

function uploadTexture(gl, texture, image) {
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
}

function noopRenderer() {
  return {
    enabled: false,
    setBackgroundTransition() {},
    invalidate() {},
    destroy() {},
  };
}

export function createLiquidGlassRenderer({ canvas, surfaceSelector = '[data-liquid-surface]' } = {}) {
  if (!(canvas instanceof HTMLCanvasElement)) return noopRenderer();

  const reducedTransparency = window.matchMedia('(prefers-reduced-transparency: reduce)');
  const forcedColors = window.matchMedia('(forced-colors: active)');
  if (reducedTransparency.matches || forcedColors.matches) {
    document.documentElement.classList.add('glass-fallback');
    canvas.dataset.renderer = 'fallback';
    return noopRenderer();
  }

  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
  });

  if (!gl) {
    document.documentElement.classList.add('glass-fallback');
    canvas.dataset.renderer = 'fallback';
    return noopRenderer();
  }

  let program;
  let textureFrom;
  let textureTo;
  let vertexArray;
  let locations;
  let frame = 0;
  let enabled = true;
  let destroyed = false;
  let imageFrom = null;
  let imageTo = null;
  let transitionStart = 0;
  let transitionDuration = 0;
  let transitionMix = 1;
  let redrawUntil = 0;

  const initializeResources = () => {
    program = createProgram(gl);
    vertexArray = gl.createVertexArray();
    if (!vertexArray) throw new Error('Unable to create a WebGL vertex array');
    gl.bindVertexArray(vertexArray);
    textureFrom = createTexture(gl);
    textureTo = createTexture(gl);
    locations = {
      textureFrom: gl.getUniformLocation(program, 'uTextureFrom'),
      textureTo: gl.getUniformLocation(program, 'uTextureTo'),
      fromUv: gl.getUniformLocation(program, 'uFromUv'),
      toUv: gl.getUniformLocation(program, 'uToUv'),
      mix: gl.getUniformLocation(program, 'uMix'),
      viewport: gl.getUniformLocation(program, 'uViewport'),
      dpr: gl.getUniformLocation(program, 'uDpr'),
      lodScale: gl.getUniformLocation(program, 'uLodScale'),
      light: gl.getUniformLocation(program, 'uLight'),
      surfaceCount: gl.getUniformLocation(program, 'uSurfaceCount'),
      rects: gl.getUniformLocation(program, 'uRects[0]'),
      radii: gl.getUniformLocation(program, 'uRadii[0]'),
      optics: gl.getUniformLocation(program, 'uOptics[0]'),
      look: gl.getUniformLocation(program, 'uLook[0]'),
      tint: gl.getUniformLocation(program, 'uTint[0]'),
      glint: gl.getUniformLocation(program, 'uGlint[0]'),
      press: gl.getUniformLocation(program, 'uPress[0]'),
    };
    gl.useProgram(program);
    gl.uniform1i(locations.textureFrom, 0);
    gl.uniform1i(locations.textureTo, 1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  };

  const setFallback = (reason = 'unavailable') => {
    enabled = false;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    canvas.dataset.renderer = reason;
    document.documentElement.classList.remove('has-webgl-glass');
    document.documentElement.classList.add('glass-fallback');
  };

  try {
    initializeResources();
    document.documentElement.classList.add('has-webgl-glass');
    document.documentElement.classList.remove('glass-fallback');
    canvas.dataset.renderer = 'webgl';
  } catch (error) {
    // Surface the real reason: a silent fall back to the CSS material is hard to
    // tell apart from a styling problem.
    canvas.dataset.rendererError = String((error && error.message) || error).slice(0, 400);
    setFallback('shader-error');
    return noopRenderer();
  }

  // Key light: up and to the left. Screen coordinates are bottom-left origin, so
  // "up" is +y and this is the 135° direction.
  const LIGHT_ANGLE = Math.PI * 0.75;
  const lightX = Math.cos(LIGHT_ANGLE);
  const lightY = Math.sin(LIGHT_ANGLE);

  // Blur radii are authored in CSS pixels; mip levels are in texture texels.
  let lodScale = 1;
  const updateLodScale = (image) => {
    if (!image?.naturalWidth) return;
    const viewportWidth = Math.max(1, window.innerWidth);
    const viewportHeight = Math.max(1, window.innerHeight);
    const uv = computeCoverUv(image.naturalWidth, image.naturalHeight, viewportWidth, viewportHeight);
    lodScale = Math.max(
      (uv.scaleX * image.naturalWidth) / viewportWidth,
      (uv.scaleY * image.naturalHeight) / viewportHeight,
    );
  };

  const render = (now = performance.now()) => {
    frame = 0;
    if (!enabled || destroyed || document.hidden || !imageTo) return;

    const viewportWidth = Math.max(1, window.innerWidth);
    const viewportHeight = Math.max(1, window.innerHeight);
    const dprLimit = viewportWidth < 960 ? 1.25 : 1.5;
    const dpr = Math.min(window.devicePixelRatio || 1, dprLimit);
    const width = Math.round(viewportWidth * dpr);
    const height = Math.round(viewportHeight * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    if (transitionDuration > 0) {
      transitionMix = clamp((now - transitionStart) / transitionDuration, 0, 1);
    } else {
      transitionMix = 1;
    }

    const elements = Array.from(document.querySelectorAll(surfaceSelector)).filter((element) => {
      if (element.hidden || !element.isConnected) return false;
      if (element.closest('[aria-hidden="true"], .is-hidden')) return false;
      const style = getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const rect = element.getBoundingClientRect();
      return rect.width > 2 && rect.height > 2 && rect.bottom > 0 && rect.top < viewportHeight;
    }).slice(0, MAX_SURFACES);
    const rects = new Float32Array(MAX_SURFACES * 4);
    const radii = new Float32Array(MAX_SURFACES);
    const optics = new Float32Array(MAX_SURFACES * 4);
    const look = new Float32Array(MAX_SURFACES * 4);
    const tint = new Float32Array(MAX_SURFACES * 4);
    const glint = new Float32Array(MAX_SURFACES * 2);
    const press = new Float32Array(MAX_SURFACES);

    elements.forEach((element, index) => {
      const rect = element.getBoundingClientRect();
      const normalized = normalizeSurfaceRect(rect, viewportWidth, viewportHeight);
      rects.set([
        normalized.x * viewportWidth,
        normalized.y * viewportHeight,
        normalized.width * viewportWidth,
        normalized.height * viewportHeight,
      ], index * 4);

      const material = resolveMaterial(element);
      const radius = parseFloat(getComputedStyle(element).borderTopLeftRadius) || Math.min(rect.width, rect.height) / 2;
      radii[index] = Math.min(radius, Math.min(rect.width, rect.height) / 2);

      // `refraction` and `blur` are authored in CSS pixels for a mid-sized pane.
      // On a short control (a 56px pill) an absolute 27px of lens displacement
      // would pull the whole capsule into its own rim and read as a bright fan,
      // so both scale with the element's short side. The capture band already
      // scales on its own, which keeps the optical slope constant across sizes.
      const minHalf = Math.min(rect.width, rect.height) / 2;
      const solidScale = clamp(minHalf / 110, 0.3, 1.1);
      const frostScale = clamp(minHalf / 90, 0.45, 1);

      optics.set([
        material.edgeReach,
        material.edgeWidth,
        material.refraction * solidScale,
        material.dispersion,
      ], index * 4);

      const isLight = element.dataset.glassTone === 'light' ? 1 : 0;
      look.set([material.blur * frostScale, material.tint, isLight, material.rim], index * 4);
      tint.set([0, 0, 0, material.highlight], index * 4);

      const glintPoint = parseGlint(element.dataset.glint, rect);
      glint[index * 2] = glintPoint[0];
      // Fragment coordinates use a bottom-left origin, so flip the pointer's y.
      glint[index * 2 + 1] = glintPoint[0] < 0 ? -1 : viewportHeight - glintPoint[1];
      press[index] = element.dataset.pressed === 'true' ? 1 : 0;
    });

    const fromImage = imageFrom || imageTo;
    const fromUv = computeCoverUv(fromImage.naturalWidth, fromImage.naturalHeight, viewportWidth, viewportHeight);
    const toUv = computeCoverUv(imageTo.naturalWidth, imageTo.naturalHeight, viewportWidth, viewportHeight);

    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textureFrom);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, textureTo);
    gl.uniform4f(locations.fromUv, fromUv.offsetX, fromUv.offsetY, fromUv.scaleX, fromUv.scaleY);
    gl.uniform4f(locations.toUv, toUv.offsetX, toUv.offsetY, toUv.scaleX, toUv.scaleY);
    gl.uniform1f(locations.mix, transitionMix);
    gl.uniform2f(locations.viewport, viewportWidth, viewportHeight);
    gl.uniform1f(locations.dpr, dpr);
    gl.uniform1f(locations.lodScale, lodScale);
    gl.uniform2f(locations.light, lightX, lightY);
    gl.uniform1i(locations.surfaceCount, elements.length);
    gl.uniform4fv(locations.rects, rects);
    gl.uniform1fv(locations.radii, radii);
    gl.uniform4fv(locations.optics, optics);
    gl.uniform4fv(locations.look, look);
    gl.uniform4fv(locations.tint, tint);
    gl.uniform2fv(locations.glint, glint);
    gl.uniform1fv(locations.press, press);
    gl.bindVertexArray(vertexArray);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.dataset.surfaceCount = String(elements.length);

    if (transitionMix < 1 || now < redrawUntil) frame = requestAnimationFrame(render);
  };

  const invalidate = (duration = 0) => {
    if (!enabled || destroyed) return;
    redrawUntil = Math.max(redrawUntil, performance.now() + Math.max(0, duration));
    if (frame) return;
    frame = requestAnimationFrame(render);
  };

  const setBackgroundTransition = (fromImage, toImage, duration = 700) => {
    if (!enabled || destroyed) return;
    if (!toImage?.complete || !toImage.naturalWidth) {
      if (!imageTo) setFallback('texture-error');
      return;
    }
    try {
      imageFrom = fromImage?.complete && fromImage.naturalWidth ? fromImage : toImage;
      imageTo = toImage;
      uploadTexture(gl, textureFrom, imageFrom);
      uploadTexture(gl, textureTo, imageTo);
      updateLodScale(imageTo);
      transitionStart = performance.now();
      transitionDuration = Math.max(0, duration);
      transitionMix = transitionDuration > 0 ? 0 : 1;
      invalidate();
    } catch {
      setFallback('texture-error');
    }
  };

  const handleLayoutChange = () => invalidate();
  const handleVisibility = () => { if (!document.hidden) invalidate(); };
  const handleContextLost = (event) => {
    event.preventDefault();
    enabled = false;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    canvas.dataset.renderer = 'context-lost';
    document.documentElement.classList.remove('has-webgl-glass');
    document.documentElement.classList.add('glass-fallback');
  };
  const handleContextRestored = () => {
    if (destroyed) return;
    try {
      initializeResources();
      if (imageTo) {
        uploadTexture(gl, textureFrom, imageFrom || imageTo);
        uploadTexture(gl, textureTo, imageTo);
      }
      enabled = true;
      canvas.dataset.renderer = 'webgl';
      document.documentElement.classList.add('has-webgl-glass');
      document.documentElement.classList.remove('glass-fallback');
      invalidate();
    } catch {
      setFallback('context-restore-error');
    }
  };
  window.addEventListener('resize', handleLayoutChange, { passive: true });
  window.addEventListener('scroll', handleLayoutChange, { passive: true });
  document.addEventListener('visibilitychange', handleVisibility);
  canvas.addEventListener('webglcontextlost', handleContextLost);
  canvas.addEventListener('webglcontextrestored', handleContextRestored);

  return {
    get enabled() { return enabled; },
    setBackgroundTransition,
    invalidate,
    destroy() {
      destroyed = true;
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('resize', handleLayoutChange);
      window.removeEventListener('scroll', handleLayoutChange);
      document.removeEventListener('visibilitychange', handleVisibility);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      if (!gl.isContextLost()) {
        if (program) gl.deleteProgram(program);
        if (textureFrom) gl.deleteTexture(textureFrom);
        if (textureTo) gl.deleteTexture(textureTo);
        if (vertexArray) gl.deleteVertexArray(vertexArray);
      }
      document.documentElement.classList.remove('has-webgl-glass');
    },
  };
}
