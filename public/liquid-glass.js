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
uniform int uSurfaceCount;
uniform vec4 uRects[MAX_SURFACES];
uniform float uRadii[MAX_SURFACES];
uniform float uStrengths[MAX_SURFACES];

out vec4 outColor;

float roundedBoxSdf(vec2 point, vec4 rect, float radius) {
  vec2 halfSize = rect.zw * 0.5;
  vec2 center = rect.xy + halfSize;
  vec2 q = abs(point - center) - halfSize + vec2(radius);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}

vec3 sampleScene(vec2 screenUv) {
  vec2 safeUv = clamp(screenUv, vec2(0.001), vec2(0.999));
  vec2 fromUv = uFromUv.xy + safeUv * uFromUv.zw;
  vec2 toUv = uToUv.xy + safeUv * uToUv.zw;
  return mix(texture(uTextureFrom, fromUv).rgb, texture(uTextureTo, toUv).rgb, uMix);
}

void main() {
  vec2 point = gl_FragCoord.xy / uDpr;
  vec2 screenUv = point / uViewport;
  float bestMask = 0.0;
  float bestDistance = 100000.0;
  int surfaceIndex = -1;

  for (int index = 0; index < MAX_SURFACES; index += 1) {
    if (index >= uSurfaceCount) break;
    float distance = roundedBoxSdf(point, uRects[index], uRadii[index]);
    float mask = 1.0 - smoothstep(-1.25, 1.25, distance);
    if (mask > bestMask || (mask > 0.99 && abs(distance) < abs(bestDistance))) {
      bestMask = mask;
      bestDistance = distance;
      surfaceIndex = index;
    }
  }

  if (surfaceIndex < 0 || bestMask <= 0.001) {
    outColor = vec4(0.0);
    return;
  }

  vec4 rect = uRects[surfaceIndex];
  float radius = uRadii[surfaceIndex];
  float strength = uStrengths[surfaceIndex];
  vec2 center = rect.xy + rect.zw * 0.5;
  float distanceX = roundedBoxSdf(point + vec2(1.0, 0.0), rect, radius) - roundedBoxSdf(point - vec2(1.0, 0.0), rect, radius);
  float distanceY = roundedBoxSdf(point + vec2(0.0, 1.0), rect, radius) - roundedBoxSdf(point - vec2(0.0, 1.0), rect, radius);
  vec2 normal = normalize(vec2(distanceX, distanceY) + vec2(0.0001));
  float insideDistance = max(-bestDistance, 0.0);
  float edgeWidth = min(30.0, radius * 0.78 + 7.0);
  float edge = 1.0 - smoothstep(0.0, edgeWidth, insideDistance);
  float expansive = smoothstep(20.0, 22.0, strength);
  float edgeProfile = mix(edge, pow(edge, 1.5), expansive);
  vec2 local = (point - center) / max(rect.zw, vec2(1.0));
  float centerLens = max(0.0, 1.0 - dot(local * 1.45, local * 1.45));

  vec2 refractedUv = screenUv;
  refractedUv -= normal * edgeProfile * strength / uViewport;
  float lensStrength = min(strength, 17.0);
  refractedUv -= ((point - center) / uViewport) * centerLens * (0.0055 + lensStrength * 0.00012);

  vec2 blurStep = vec2(1.35) / uViewport;
  vec3 blurred = sampleScene(refractedUv) * 0.42;
  blurred += sampleScene(refractedUv + vec2(blurStep.x, 0.0)) * 0.145;
  blurred += sampleScene(refractedUv - vec2(blurStep.x, 0.0)) * 0.145;
  blurred += sampleScene(refractedUv + vec2(0.0, blurStep.y)) * 0.145;
  blurred += sampleScene(refractedUv - vec2(0.0, blurStep.y)) * 0.145;

  float spectralBand = 1.0 - smoothstep(1.5, 10.0, insideDistance);
  float spectralPixels = mix(1.0, 2.8, expansive);
  vec2 dispersionStep = normal * spectralBand * spectralPixels / uViewport;
  vec3 redWavelength = sampleScene(refractedUv + dispersionStep * 0.65);
  vec3 greenWavelength = sampleScene(refractedUv);
  vec3 blueWavelength = sampleScene(refractedUv - dispersionStep);
  vec3 dispersed = vec3(
    redWavelength.r,
    greenWavelength.g,
    blueWavelength.b
  );
  float dispersionMix = spectralBand * mix(0.36, 0.72, expansive);
  vec3 color = mix(blurred, dispersed, dispersionMix);
  float rimDirection = 0.5 + 0.5 * dot(normal, normalize(vec2(-0.42, 0.91)));
  float caustic = expansive * pow(edge, 2.4);
  color += vec3(0.055) * caustic * (0.35 + rimDirection * 0.65);
  color -= vec3(0.022) * caustic * (1.0 - rimDirection);
  float alpha = mix(0.965, 0.99, clamp((strength - 9.0) / 8.0, 0.0, 1.0));
  outColor = vec4(color, bestMask * alpha);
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
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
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
      surfaceCount: gl.getUniformLocation(program, 'uSurfaceCount'),
      rects: gl.getUniformLocation(program, 'uRects[0]'),
      radii: gl.getUniformLocation(program, 'uRadii[0]'),
      strengths: gl.getUniformLocation(program, 'uStrengths[0]'),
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
  } catch {
    setFallback('shader-error');
    return noopRenderer();
  }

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
    const strengths = new Float32Array(MAX_SURFACES);

    elements.forEach((element, index) => {
      const rect = element.getBoundingClientRect();
      const normalized = normalizeSurfaceRect(rect, viewportWidth, viewportHeight);
      rects.set([
        normalized.x * viewportWidth,
        normalized.y * viewportHeight,
        normalized.width * viewportWidth,
        normalized.height * viewportHeight,
      ], index * 4);
      const radius = parseFloat(getComputedStyle(element).borderTopLeftRadius) || Math.min(rect.width, rect.height) / 2;
      radii[index] = Math.min(radius, Math.min(rect.width, rect.height) / 2);
      const variant = element.dataset.liquidVariant || 'regular';
      strengths[index] = variant === 'expansive' ? 24 : (variant === 'prominent' ? 17 : (variant === 'compact' ? 13 : 10));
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
    gl.uniform1i(locations.surfaceCount, elements.length);
    gl.uniform4fv(locations.rects, rects);
    gl.uniform1fv(locations.radii, radii);
    gl.uniform1fv(locations.strengths, strengths);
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
