const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const state = {
  network: null,
  ipv4: '不可用',
  ipv6: '不可用',
  apiLocation: '不可用',
};

function setText(id, value) {
  const element = $(id);
  if (!element) return;
  element.textContent = value || '—';
  element.classList.remove('skeleton');
}

function countryFlag(code) {
  if (!/^[a-z]{2}$/i.test(code || '')) return '🌐';
  return code.toUpperCase().replace(/[A-Z]/g, (letter) =>
    String.fromCodePoint(127397 + letter.charCodeAt(0))
  );
}

function errorMessage(data, fallback = '请求失败') {
  if (typeof data?.error === 'string') return data.error;
  if (typeof data?.error?.message === 'string') return data.error.message;
  return fallback;
}

async function fetchWithTimeout(url, options = {}, timeout = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url, options, timeout) {
  const response = await fetchWithTimeout(url, options, timeout);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(errorMessage(data, `HTTP ${response.status}`));
  return data;
}

async function fetchText(url, timeout = 5500) {
  const response = await fetchWithTimeout(url, { cache: 'no-store' }, timeout);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.text()).trim();
}

let toastTimer;
function showToast(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2200);
}

// Two image layers keep the current illustration visible until the next one is ready.
const sceneImages = [$('scene-image-a'), $('scene-image-b')];
let activeSceneImage = null;
let backgroundRequest = 0;
const glassSurfaces = Array.from(document.querySelectorAll('[data-glass]'));
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let backgroundSample = null;
let glassSampleFrame = 0;
let rebuildBackgroundSample = false;

function fallbackGlassTones() {
  const tone = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  glassSurfaces.forEach((surface) => {
    surface.dataset.glassTone = tone;
    surface.style.removeProperty('--sample-rgb');
  });
}

function captureBackgroundSample() {
  const image = activeSceneImage;
  if (!image?.complete || !image.naturalWidth || !image.naturalHeight) {
    backgroundSample = null;
    return false;
  }

  const viewportWidth = Math.max(1, window.innerWidth);
  const viewportHeight = Math.max(1, window.innerHeight);
  const width = 72;
  const height = Math.max(48, Math.min(112, Math.round(width * viewportHeight / viewportWidth)));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return false;

  const imageRatio = image.naturalWidth / image.naturalHeight;
  const viewportRatio = viewportWidth / viewportHeight;
  let sourceX = 0;
  let sourceY = 0;
  let sourceWidth = image.naturalWidth;
  let sourceHeight = image.naturalHeight;

  if (imageRatio > viewportRatio) {
    sourceWidth = image.naturalHeight * viewportRatio;
    sourceX = (image.naturalWidth - sourceWidth) / 2;
  } else {
    sourceHeight = image.naturalWidth / viewportRatio;
    sourceY = (image.naturalHeight - sourceHeight) / 2;
  }

  try {
    context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, width, height);
    backgroundSample = {
      width,
      height,
      pixels: context.getImageData(0, 0, width, height).data,
    };
    return true;
  } catch {
    backgroundSample = null;
    return false;
  }
}

function sampleSurfaceColor(surface) {
  if (!backgroundSample) return null;
  const rect = surface.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return null;

  const viewportWidth = Math.max(1, window.innerWidth);
  const viewportHeight = Math.max(1, window.innerHeight);
  const left = Math.max(0, Math.min(backgroundSample.width - 1, Math.floor(rect.left / viewportWidth * backgroundSample.width)));
  const top = Math.max(0, Math.min(backgroundSample.height - 1, Math.floor(rect.top / viewportHeight * backgroundSample.height)));
  const right = Math.max(left + 1, Math.min(backgroundSample.width, Math.ceil(rect.right / viewportWidth * backgroundSample.width)));
  const bottom = Math.max(top + 1, Math.min(backgroundSample.height, Math.ceil(rect.bottom / viewportHeight * backgroundSample.height)));
  let red = 0;
  let green = 0;
  let blue = 0;
  let count = 0;

  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const offset = (y * backgroundSample.width + x) * 4;
      red += backgroundSample.pixels[offset];
      green += backgroundSample.pixels[offset + 1];
      blue += backgroundSample.pixels[offset + 2];
      count += 1;
    }
  }

  if (!count) return null;
  return {
    red: Math.round(red / count),
    green: Math.round(green / count),
    blue: Math.round(blue / count),
  };
}

function applyGlassTones() {
  if (!backgroundSample) {
    fallbackGlassTones();
    return;
  }

  glassSurfaces.forEach((surface) => {
    const color = sampleSurfaceColor(surface);
    if (!color) return;
    const luminance = color.red * 0.2126 + color.green * 0.7152 + color.blue * 0.0722;
    surface.dataset.glassTone = luminance >= 148 ? 'light' : 'dark';
    surface.style.setProperty('--sample-rgb', `${color.red}, ${color.green}, ${color.blue}`);
  });
}

function queueGlassSampling(rebuild = false) {
  rebuildBackgroundSample ||= rebuild;
  if (glassSampleFrame) return;
  glassSampleFrame = requestAnimationFrame(() => {
    glassSampleFrame = 0;
    const shouldRebuild = rebuildBackgroundSample;
    rebuildBackgroundSample = false;
    if (shouldRebuild && !captureBackgroundSample()) fallbackGlassTones();
    applyGlassTones();
  });
}

for (const surface of glassSurfaces) {
  let pointerFrame = 0;
  let pointerX = 0;
  let pointerY = 0;
  surface.addEventListener('pointermove', (event) => {
    if (reducedMotion.matches || event.pointerType === 'touch') return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (pointerFrame) return;
    pointerFrame = requestAnimationFrame(() => {
      pointerFrame = 0;
      const rect = surface.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, pointerX - rect.left));
      const y = Math.max(0, Math.min(rect.height, pointerY - rect.top));
      surface.style.setProperty('--pointer-x', `${x}px`);
      surface.style.setProperty('--pointer-y', `${y}px`);
      surface.style.setProperty('--shift-x', `${((x / rect.width) - 0.5) * 2.4}px`);
      surface.style.setProperty('--shift-y', `${((y / rect.height) - 0.5) * 2.4}px`);
      surface.dataset.interacting = 'true';
    });
  });
  surface.addEventListener('pointerleave', () => {
    if (pointerFrame) cancelAnimationFrame(pointerFrame);
    pointerFrame = 0;
    surface.removeAttribute('data-interacting');
    surface.style.setProperty('--shift-x', '0px');
    surface.style.setProperty('--shift-y', '0px');
  });
}

function loadBackground() {
  const requestId = ++backgroundRequest;
  const nextImage = activeSceneImage === sceneImages[0] ? sceneImages[1] : sceneImages[0];
  const previousImage = activeSceneImage;
  const refreshButton = $('refresh-background');
  refreshButton.disabled = true;

  nextImage.onload = () => {
    if (requestId !== backgroundRequest) return;
    nextImage.classList.add('is-active');
    previousImage?.classList.remove('is-active');
    activeSceneImage = nextImage;
    refreshButton.disabled = false;
    queueGlassSampling(true);
    if (previousImage) {
      setTimeout(() => {
        if (previousImage !== activeSceneImage) previousImage.removeAttribute('src');
      }, 1100);
    }
  };
  nextImage.onerror = () => {
    if (requestId !== backgroundRequest) return;
    refreshButton.disabled = false;
    showToast(previousImage ? '背景加载失败，已保留当前图片' : '随机背景暂时不可用');
  };
  nextImage.crossOrigin = 'anonymous';
  nextImage.src = `https://elaina.haokun.me/?t=${Date.now()}-${requestId}`;
}

$('refresh-background').addEventListener('click', loadBackground);
loadBackground();

const interfaceElement = $('interface');
function hideInterface() {
  document.body.classList.add('ui-hidden');
  interfaceElement.classList.add('is-hidden');
  interfaceElement.setAttribute('aria-hidden', 'true');
  $('restore-ui').hidden = false;
  queueGlassSampling();
  $('restore-ui').focus();
}
function restoreInterface() {
  document.body.classList.remove('ui-hidden');
  interfaceElement.classList.remove('is-hidden');
  interfaceElement.removeAttribute('aria-hidden');
  $('restore-ui').hidden = true;
  queueGlassSampling();
  $('hide-ui').focus();
}
$('hide-ui').addEventListener('click', hideInterface);
$('restore-ui').addEventListener('click', restoreInterface);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && interfaceElement.classList.contains('is-hidden')) restoreInterface();
});

const journalTabs = Array.from(document.querySelectorAll('.journal-tab'));
const journalPanels = Array.from(document.querySelectorAll('.journal-page'));
function activateJournalTab(tab, focus = false) {
  if (!journalTabs.includes(tab)) return;
  journalTabs.forEach((button) => {
    const selected = button === tab;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
  });
  journalPanels.forEach((panel) => { panel.hidden = panel.id !== tab.getAttribute('aria-controls'); });
  try {
    localStorage.setItem('network-view', tab.id);
  } catch {
    // Storage may be unavailable in strict privacy modes; the active tab still works.
  }
  if (focus) tab.focus();
  requestAnimationFrame(renderCharts);
}

journalTabs.forEach((tab, index) => {
  tab.addEventListener('click', () => activateJournalTab(tab));
  tab.addEventListener('keydown', (event) => {
    let targetIndex = index;
    if (event.key === 'ArrowRight') targetIndex = (index + 1) % journalTabs.length;
    else if (event.key === 'ArrowLeft') targetIndex = (index - 1 + journalTabs.length) % journalTabs.length;
    else if (event.key === 'Home') targetIndex = 0;
    else if (event.key === 'End') targetIndex = journalTabs.length - 1;
    else return;
    event.preventDefault();
    activateJournalTab(journalTabs[targetIndex], true);
  });
});
let savedViewId = '';
try {
  savedViewId = localStorage.getItem('network-view') || '';
} catch {
  savedViewId = '';
}
const savedView = journalTabs.find((tab) => tab.id === savedViewId) || journalTabs[0];
activateJournalTab(savedView);

function updateSummary() {
  const info = state.network;
  if (!info) return;
  const location = [info.location?.city, info.location?.region, info.location?.country].filter(Boolean).join(' · ') || '未知位置';
  $('network-summary').textContent = `当前通过 ${info.isp?.name || '未知网络'}，从 ${location} 接入 ${info.node?.name || '未知'} 节点。`;
}

function rttTone(value) {
  if (!Number.isFinite(value) || value <= 0) return 'idle';
  if (value > 300) return 'bad';
  if (value > 150) return 'warn';
  return 'good';
}

async function measureHandshake() {
  setText('handshake-rtt', '测速中');
  try {
    await fetchWithTimeout(`/api/ping?warmup=${Date.now()}`, { cache: 'no-store' }, 4500);
    const started = performance.now();
    await fetchWithTimeout(`/api/ping?measure=${Date.now()}`, { cache: 'no-store' }, 4500);
    const duration = Math.max(1, Math.round(performance.now() - started));
    setText('handshake-rtt', `${duration} ms`);
    setText('rtt-caption', 'HTTP 往返测量');
  } catch {
    setText('handshake-rtt', '不可用');
    setText('rtt-caption', '测量超时');
  }
}

async function loadNetworkInfo() {
  try {
    const info = await fetchJson('/api/ip', { cache: 'no-store' }, 6500);
    state.network = info;
    setText('connection-ip', info.ip);
    setText('detail-current-ip', info.ip);
    setText('isp-name', info.isp?.name || '未知网络');
    setText('raw-isp', info.isp?.raw || '未知');
    setText('node-name', `${countryFlag(info.node?.iso)} ${info.node?.name || '未知'}`);
    setText('node-code', `${info.node?.code || 'UNK'} · Cloudflare Edge`);
    const place = [info.location?.city, info.location?.region].filter(Boolean).join(' · ') || '未知位置';
    setText('location-name', place);
    setText('country-code', info.location?.country || 'Cloudflare Geo');
    setText('cf-location', [info.location?.city, info.location?.region, info.location?.country].filter(Boolean).join(', ') || '未知');
    setText('hero-location', `${countryFlag(info.location?.country)} ${place}`);
    setText('asn-value', info.asn ? `AS${info.asn}` : '未知');
    if (Number(info.rtt) > 0) {
      setText('handshake-rtt', `${info.rtt} ms`);
      setText('rtt-caption', 'Cloudflare TCP RTT');
    } else {
      measureHandshake();
    }
    updateSummary();
    $('copy-ip').disabled = false;
    document.querySelector('.service-state').classList.add('is-online');
    setText('service-status', '连接正常');
    return info;
  } catch (error) {
    setText('connection-ip', '连接信息不可用');
    setText('detail-current-ip', '不可用');
    setText('service-status', '连接失败');
    $('network-summary').textContent = `暂时无法读取 Cloudflare 网络信息：${error.message}`;
    throw error;
  }
}

async function loadIpVersion(version) {
  const id = version === 4 ? 'ipv4-address' : 'ipv6-address';
  const url = version === 4 ? 'https://ipv4.icanhazip.com' : 'https://ipv6.icanhazip.com';
  try {
    const value = await fetchText(url);
    state[`ipv${version}`] = value || '不可用';
    setText(id, state[`ipv${version}`]);
    return value;
  } catch {
    setText(id, '不可用');
    throw new Error(`IPv${version} 不可用`);
  }
}

async function loadExternalLocation(ipv4Promise) {
  try {
    const ipv4 = await ipv4Promise;
    if (!ipv4) throw new Error('IPv4 不可用');
    const data = await fetchJson(`https://ipapi.co/${encodeURIComponent(ipv4)}/json/`, { cache: 'no-store' }, 6500);
    state.apiLocation = [data.city, data.region, data.country_name].filter(Boolean).join(', ') || '未知';
    setText('api-location', state.apiLocation);
    return state.apiLocation;
  } catch {
    setText('api-location', '不可用');
    throw new Error('外部归属地不可用');
  }
}

$('copy-ip').addEventListener('click', async () => {
  const ip = state.network?.ip;
  if (!ip) return;
  try {
    await navigator.clipboard.writeText(ip);
    $('copy-ip').querySelector('span').textContent = '已复制';
    showToast('IP 地址已复制');
    setTimeout(() => { $('copy-ip').querySelector('span').textContent = '复制'; }, 1600);
  } catch {
    showToast('浏览器未允许复制，请手动选择 IP');
  }
});

// Realtime latency monitor: one request at a time, with per-target histories.
const pingTargets = [
  { id: 'home', name: '本站', url: '/api/ping', local: true },
  { id: 'blog', name: 'Blog', url: 'https://haokun.me/' },
  { id: 'bilibili', name: 'Bilibili', url: 'https://www.bilibili.com/favicon.ico' },
  { id: 'microsoft', name: 'Microsoft', url: 'https://www.microsoft.com/favicon.ico' },
  { id: 'visa', name: 'Visa', url: 'https://www.visa.cn/favicon.ico' },
  { id: 'google', name: 'Google', url: 'https://www.google.com/favicon.ico' },
  { id: 'steam', name: 'Steam', url: 'https://store.steampowered.com/favicon.ico' },
  { id: 'cloudflare', name: 'Cloudflare', url: 'https://www.cloudflare.com/favicon.ico' },
];
const histories = new Map(pingTargets.map((target) => [target.id, Array(200).fill(null)]));
let currentTargetId = 'home';
let monitorActive = false;
let monitorTimer = 0;
let monitorController = null;
let monitorGeneration = 0;

const tabs = $('ping-targets');
for (const target of pingTargets) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'target-tab';
  button.dataset.target = target.id;
  button.textContent = target.name;
  button.setAttribute('aria-pressed', String(target.id === currentTargetId));
  button.addEventListener('click', () => selectPingTarget(target.id));
  tabs.append(button);
}

function currentTarget() {
  return pingTargets.find((target) => target.id === currentTargetId) || pingTargets[0];
}

function selectPingTarget(id) {
  if (id === currentTargetId) return;
  currentTargetId = id;
  monitorGeneration += 1;
  monitorController?.abort();
  clearTimeout(monitorTimer);
  for (const button of tabs.children) {
    button.setAttribute('aria-pressed', String(button.dataset.target === id));
  }
  $('ping-current').textContent = '— ms';
  $('ping-tone').removeAttribute('data-tone');
  $('ping-target-label').textContent = `${currentTarget().name} · 每秒更新`;
  $('dialog-title').textContent = `${currentTarget().name} · 详细延迟历史`;
  renderCharts();
  if (monitorActive && !document.hidden) schedulePing(0);
}

tabs.addEventListener('keydown', (event) => {
  const buttons = Array.from(tabs.querySelectorAll('.target-tab'));
  const index = buttons.indexOf(event.target);
  if (index < 0) return;
  let nextIndex = index;
  if (event.key === 'ArrowRight') nextIndex = (index + 1) % buttons.length;
  else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + buttons.length) % buttons.length;
  else if (event.key === 'Home') nextIndex = 0;
  else if (event.key === 'End') nextIndex = buttons.length - 1;
  else return;
  event.preventDefault();
  buttons[nextIndex].focus();
  selectPingTarget(buttons[nextIndex].dataset.target);
});

function schedulePing(delay = 1000) {
  clearTimeout(monitorTimer);
  const generation = monitorGeneration;
  monitorTimer = setTimeout(() => runPing(generation), delay);
}

async function runPing(generation) {
  if (!monitorActive || document.hidden || generation !== monitorGeneration) return;
  const target = currentTarget();
  const controller = new AbortController();
  monitorController = controller;
  const timeout = setTimeout(() => controller.abort(), 5000);
  const started = performance.now();
  let duration = null;

  try {
    const separator = target.url.includes('?') ? '&' : '?';
    const options = { cache: 'no-store', signal: controller.signal };
    if (!target.local) {
      options.mode = 'no-cors';
      options.method = 'HEAD';
    }
    await fetch(`${target.url}${separator}t=${Date.now()}`, options);
    duration = Math.max(1, Math.round(performance.now() - started));
  } catch {
    duration = null;
  } finally {
    clearTimeout(timeout);
    if (monitorController === controller) monitorController = null;
  }

  if (generation !== monitorGeneration || target.id !== currentTargetId) return;
  const history = histories.get(target.id);
  history.shift();
  history.push(duration);
  $('ping-current').textContent = duration == null ? '超时' : `${duration} ms`;
  $('ping-tone').dataset.tone = duration == null ? 'bad' : rttTone(duration);
  renderCharts();
  if (monitorActive && !document.hidden) schedulePing(1000);
}

function startMonitor() {
  if (monitorActive) return;
  monitorActive = true;
  monitorGeneration += 1;
  schedulePing(0);
}

function stopMonitor() {
  monitorActive = false;
  monitorGeneration += 1;
  clearTimeout(monitorTimer);
  monitorController?.abort();
  monitorController = null;
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopMonitor();
  else startMonitor();
});

const chartDialog = $('chart-dialog');
$('open-chart').addEventListener('click', () => {
  $('dialog-title').textContent = `${currentTarget().name} · 详细延迟历史`;
  chartDialog.showModal();
  queueGlassSampling();
  requestAnimationFrame(renderCharts);
});
$('close-chart').addEventListener('click', () => chartDialog.close());
chartDialog.addEventListener('click', (event) => {
  if (event.target === chartDialog) chartDialog.close();
});

function chartColor(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function drawChart(canvas, data, detailed = false) {
  if (!canvas?.parentElement) return;
  const width = canvas.parentElement.clientWidth;
  const height = canvas.parentElement.clientHeight;
  if (!width || !height) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const pixelWidth = Math.round(width * dpr);
  const pixelHeight = Math.round(height * dpr);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const values = data.filter((value) => Number.isFinite(value));
  const maxValue = Math.min(2000, Math.max(100, ...values));
  const inset = detailed ? 20 : 8;

  ctx.strokeStyle = chartColor('--line-soft');
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let index = 1; index < 4; index += 1) {
    const y = inset + ((height - inset * 2) * index) / 4;
    ctx.moveTo(inset, y);
    ctx.lineTo(width - inset, y);
  }
  ctx.stroke();

  const step = data.length > 1 ? (width - inset * 2) / (data.length - 1) : 0;
  const gradient = ctx.createLinearGradient(0, 0, width, 0);
  gradient.addColorStop(0, chartColor('--lavender'));
  gradient.addColorStop(1, chartColor('--moon'));
  ctx.strokeStyle = gradient;
  ctx.lineWidth = detailed ? 2.4 : 2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  let drawing = false;
  data.forEach((value, index) => {
    if (!Number.isFinite(value)) {
      drawing = false;
      return;
    }
    const x = inset + index * step;
    const y = height - inset - (value / maxValue) * (height - inset * 2);
    if (!drawing) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
    drawing = true;
  });
  ctx.stroke();
}

function updateStats(history) {
  const values = history.filter((value) => Number.isFinite(value));
  if (!values.length) {
    ['current', 'average', 'max', 'min', 'jitter'].forEach((name) => setText(`stat-${name}`, '—'));
    return;
  }
  const average = Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  const jitter = values.length > 1
    ? Math.round(values.slice(1).reduce((sum, value, index) => sum + Math.abs(value - values[index]), 0) / (values.length - 1))
    : 0;
  setText('stat-current', `${values.at(-1)} ms`);
  setText('stat-average', `${average} ms`);
  setText('stat-max', `${Math.max(...values)} ms`);
  setText('stat-min', `${Math.min(...values)} ms`);
  setText('stat-jitter', `${jitter} ms`);
}

function renderCharts() {
  const history = histories.get(currentTargetId) || [];
  drawChart($('ping-chart'), history.slice(-60));
  if (chartDialog.open) {
    drawChart($('large-ping-chart'), history, true);
    updateStats(history);
  }
}

const resizeObserver = new ResizeObserver(() => requestAnimationFrame(renderCharts));
resizeObserver.observe($('ping-chart').parentElement);
resizeObserver.observe($('large-ping-chart').parentElement);

// Download speed test.
const speedBytes = { '25m': 25_000_000, '50m': 50_000_000, '100m': 100_000_000, '200m': 200_000_000 };
let speedController = null;

function formatRate(rate) {
  if (!Number.isFinite(rate) || rate <= 0) return { value: '—', unit: 'Mbps' };
  if (rate >= 1000) return { value: (rate / 1000).toFixed(2), unit: 'Gbps' };
  return { value: rate.toFixed(1), unit: 'Mbps' };
}

function setMainRate(rate) {
  const formatted = formatRate(rate);
  $('speed-current').textContent = formatted.value;
  $('speed-unit').textContent = formatted.unit;
}

function selectedSpeedSize() {
  return document.querySelector('input[name="speed-size"]:checked')?.value || '50m';
}

function setSpeedControls(running) {
  $('speed-start').disabled = running;
  $('speed-cancel').disabled = !running;
  document.querySelectorAll('input[name="speed-size"]').forEach((input) => { input.disabled = running; });
}

async function runSpeedTest() {
  if (speedController) return;
  const size = selectedSpeedSize();
  const expectedBytes = speedBytes[size];
  speedController = new AbortController();
  setSpeedControls(true);
  $('speed-state').textContent = '连接中';
  $('speed-progress').value = 0;
  $('speed-average').textContent = '—';
  $('speed-peak').textContent = '—';
  $('speed-elapsed').textContent = '—';
  setMainRate(0);

  const started = performance.now();
  let total = 0;
  let markTime = started;
  let markBytes = 0;
  let peak = 0;

  try {
    const response = await fetch(`/api/speed/download?size=${encodeURIComponent(size)}`, {
      cache: 'no-store',
      signal: speedController.signal,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(errorMessage(data, `HTTP ${response.status}`));
    }
    if (!response.body) throw new Error('浏览器不支持流式下载');
    const contentLength = Number(response.headers.get('content-length')) || expectedBytes;
    const reader = response.body.getReader();
    $('speed-state').textContent = '测速中';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      const now = performance.now();
      const delta = (now - markTime) / 1000;
      if (delta >= 0.25) {
        const current = ((total - markBytes) * 8) / 1e6 / delta;
        peak = Math.max(peak, current);
        const elapsed = (now - started) / 1000;
        const average = (total * 8) / 1e6 / elapsed;
        setMainRate(current);
        $('speed-average').textContent = `${formatRate(average).value} ${formatRate(average).unit}`;
        $('speed-peak').textContent = `${formatRate(peak).value} ${formatRate(peak).unit}`;
        $('speed-elapsed').textContent = `${elapsed.toFixed(1)} s`;
        $('speed-progress').value = Math.min(100, (total / contentLength) * 100);
        markTime = now;
        markBytes = total;
      }
    }

    const elapsed = Math.max(0.001, (performance.now() - started) / 1000);
    const average = (total * 8) / 1e6 / elapsed;
    setMainRate(peak || average);
    $('speed-average').textContent = `${formatRate(average).value} ${formatRate(average).unit}`;
    $('speed-peak').textContent = `${formatRate(peak || average).value} ${formatRate(peak || average).unit}`;
    $('speed-elapsed').textContent = `${elapsed.toFixed(1)} s`;
    $('speed-progress').value = 100;
    $('speed-state').textContent = '完成';
  } catch (error) {
    if (error.name === 'AbortError') {
      $('speed-state').textContent = '已取消';
    } else {
      $('speed-state').textContent = '失败';
      showToast(`测速失败：${error.message}`);
    }
  } finally {
    speedController = null;
    setSpeedControls(false);
  }
}

$('speed-start').addEventListener('click', runSpeedTest);
$('speed-cancel').addEventListener('click', () => speedController?.abort());

// AI output remains automatic but is always rendered as text.
let aiStarted = false;
let aiController = null;
async function startAiAnalysis(force = false) {
  if (aiStarted && !force) return;
  aiStarted = true;
  aiController?.abort();
  aiController = new AbortController();
  const output = $('ai-output');
  const text = $('ai-text');
  output.classList.remove('is-error');
  output.classList.add('is-loading');
  $('ai-retry').hidden = true;
  text.textContent = '正在分析网络状态…';

  const info = state.network;
  const payload = {
    connection_ip: info?.ip || '未知',
    ipv4_address: state.ipv4,
    ipv6_address: state.ipv6,
    isp: info?.isp?.name || '未知',
    cf_location: [info?.location?.city, info?.location?.region, info?.location?.country].filter(Boolean).join(', ') || '未知',
    api_location: state.apiLocation,
    latency: $('handshake-rtt').textContent,
    node: info ? `${info.node?.name || '未知'} (${info.node?.code || 'UNK'})` : '未知',
  };

  try {
    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: aiController.signal,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(errorMessage(data, `服务器错误 ${response.status}`));
    }
    if (!response.body) throw new Error('浏览器不支持流式响应');

    output.classList.remove('is-loading');
    text.textContent = '';
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = '';
    let frame = 0;
    const flush = () => {
      frame = 0;
      if (!pending) return;
      text.append(document.createTextNode(pending));
      pending = '';
    };
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      pending += decoder.decode(value, { stream: true });
      if (!frame) frame = requestAnimationFrame(flush);
    }
    pending += decoder.decode();
    if (frame) cancelAnimationFrame(frame);
    flush();
    if (!text.textContent.trim()) text.textContent = '暂时没有可显示的分析结果，请重试。';
  } catch (error) {
    if (error.name === 'AbortError') return;
    output.classList.remove('is-loading');
    output.classList.add('is-error');
    text.textContent = `分析失败：${error.message}`;
    $('ai-retry').hidden = false;
  }
}

$('ai-retry').addEventListener('click', () => startAiAnalysis(true));

const networkPromise = loadNetworkInfo();
const ipv4Promise = loadIpVersion(4);
const ipv6Promise = loadIpVersion(6);
const locationPromise = loadExternalLocation(ipv4Promise);
Promise.race([
  Promise.allSettled([networkPromise, ipv4Promise, ipv6Promise, locationPromise]),
  wait(5000),
]).then(() => startAiAnalysis());

startMonitor();
renderCharts();

window.addEventListener('resize', () => queueGlassSampling(true), { passive: true });
window.addEventListener('scroll', () => queueGlassSampling(), { passive: true });
