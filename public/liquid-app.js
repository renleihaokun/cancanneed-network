import { classifySurfaceTone, createLiquidGlassRenderer, isDashboardPanelVisible } from './liquid-glass.js';

const $ = (id) => document.getElementById(id);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const mobileLayout = window.matchMedia('(max-width: 959px)');
const sceneImages = [$('scene-image-a'), $('scene-image-b')];
const renderer = createLiquidGlassRenderer({ canvas: $('liquid-canvas') });
let backgroundSample = null;
let sampleFrame = 0;
let rebuildSample = false;

function replayClass(element, className) {
  if (!element || reducedMotion.matches) return;
  element.classList.remove(className);
  requestAnimationFrame(() => {
    element.classList.add(className);
    element.addEventListener('animationend', () => element.classList.remove(className), { once: true });
  });
}

function captureBackgroundSample() {
  const image = document.querySelector('.scene-image.is-active') || sceneImages.find((candidate) => candidate.complete && candidate.naturalWidth);
  if (!image?.complete || !image.naturalWidth || !image.naturalHeight) {
    backgroundSample = null;
    return false;
  }

  const viewportWidth = Math.max(1, window.innerWidth);
  const viewportHeight = Math.max(1, window.innerHeight);
  const width = 96;
  const height = Math.max(54, Math.min(128, Math.round(width * viewportHeight / viewportWidth)));
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return false;
  canvas.width = width;
  canvas.height = height;

  const imageAspect = image.naturalWidth / image.naturalHeight;
  const viewportAspect = viewportWidth / viewportHeight;
  let sourceX = 0;
  let sourceY = 0;
  let sourceWidth = image.naturalWidth;
  let sourceHeight = image.naturalHeight;

  if (imageAspect > viewportAspect) {
    sourceWidth = image.naturalHeight * viewportAspect;
    sourceX = (image.naturalWidth - sourceWidth) / 2;
  } else {
    sourceHeight = image.naturalWidth / viewportAspect;
    sourceY = (image.naturalHeight - sourceHeight) / 2;
  }

  try {
    context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, width, height);
    backgroundSample = { width, height, pixels: context.getImageData(0, 0, width, height).data };
    return true;
  } catch {
    backgroundSample = null;
    return false;
  }
}

function sampleSurface(surface) {
  if (!backgroundSample) return [];
  const rect = surface.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return [];
  const viewportWidth = Math.max(1, window.innerWidth);
  const viewportHeight = Math.max(1, window.innerHeight);
  const points = [0.16, 0.5, 0.84];
  const samples = [];

  for (const yFactor of points) {
    for (const xFactor of points) {
      const screenX = rect.left + rect.width * xFactor;
      const screenY = rect.top + rect.height * yFactor;
      const x = Math.max(0, Math.min(backgroundSample.width - 1, Math.round(screenX / viewportWidth * (backgroundSample.width - 1))));
      const y = Math.max(0, Math.min(backgroundSample.height - 1, Math.round(screenY / viewportHeight * (backgroundSample.height - 1))));
      const offset = (y * backgroundSample.width + x) * 4;
      samples.push({
        red: backgroundSample.pixels[offset],
        green: backgroundSample.pixels[offset + 1],
        blue: backgroundSample.pixels[offset + 2],
      });
    }
  }

  return samples;
}

function fallbackSurfaceTones() {
  const tone = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.querySelectorAll('[data-glass]').forEach((surface) => {
    surface.dataset.glassTone = tone;
    surface.style.setProperty('--glass-scrim', '0.18');
  });
}

function applySurfaceTones() {
  if (!backgroundSample) {
    fallbackSurfaceTones();
    return;
  }

  document.querySelectorAll('[data-glass]').forEach((surface) => {
    const samples = sampleSurface(surface);
    if (!samples.length) return;
    const appearance = classifySurfaceTone(samples, surface.dataset.glassTone || '');
    surface.dataset.glassTone = appearance.tone;
    surface.style.setProperty('--sample-rgb', `${appearance.red}, ${appearance.green}, ${appearance.blue}`);
    surface.style.setProperty('--glass-scrim', appearance.scrim.toFixed(3));
  });
}

function queueSurfaceSampling(rebuild = false) {
  rebuildSample ||= rebuild;
  if (sampleFrame) return;
  sampleFrame = requestAnimationFrame(() => {
    sampleFrame = 0;
    const shouldRebuild = rebuildSample;
    rebuildSample = false;
    if (shouldRebuild && !captureBackgroundSample()) fallbackSurfaceTones();
    applySurfaceTones();
  });
}

function handleBackgroundChange(event) {
  const { fromImage = null, toImage = null } = event.detail || {};
  renderer.setBackgroundTransition(fromImage, toImage, reducedMotion.matches ? 0 : 700);
  requestAnimationFrame(() => queueSurfaceSampling(true));
}

window.addEventListener('liquid-background-change', handleBackgroundChange);
const initialImage = document.querySelector('.scene-image.is-active');
if (initialImage?.complete && initialImage.naturalWidth) {
  renderer.setBackgroundTransition(null, initialImage, 0);
  queueSurfaceSampling(true);
}

for (const surface of document.querySelectorAll('[data-glass]')) {
  let pointerFrame = 0;
  let pointerX = 0;
  let pointerY = 0;

  const updatePointer = () => {
    pointerFrame = 0;
    const rect = surface.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(0, Math.min(rect.width, pointerX - rect.left));
    const y = Math.max(0, Math.min(rect.height, pointerY - rect.top));
    surface.style.setProperty('--pointer-x', `${x}px`);
    surface.style.setProperty('--pointer-y', `${y}px`);
    // Fed to the shader so the specular glint tracks the pointer like Apple's
    // interactive glass, not just the CSS highlight.
    surface.dataset.glint = `${Math.round(x)},${Math.round(y)}`;
    surface.dataset.interacting = 'true';
    renderer.invalidate();
  };

  const resetPointer = () => {
    if (pointerFrame) cancelAnimationFrame(pointerFrame);
    pointerFrame = 0;
    surface.removeAttribute('data-interacting');
    surface.removeAttribute('data-pressed');
    surface.removeAttribute('data-glint');
    surface.style.setProperty('--pointer-x', '50%');
    surface.style.setProperty('--pointer-y', '16%');
    renderer.invalidate();
  };

  surface.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'touch' || reducedMotion.matches) return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    updatePointer();
  });
  surface.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' || reducedMotion.matches) return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (!pointerFrame) pointerFrame = requestAnimationFrame(updatePointer);
  });
  surface.addEventListener('pointerdown', (event) => {
    if (surface.matches('button') || event.target === surface) surface.dataset.pressed = 'true';
    if (event.pointerType === 'touch' && !reducedMotion.matches) {
      pointerX = event.clientX;
      pointerY = event.clientY;
      updatePointer();
    }
    renderer.invalidate();
  });
  surface.addEventListener('pointerup', (event) => {
    surface.removeAttribute('data-pressed');
    if (surface.matches('button')) replayClass(surface, 'is-releasing');
    if (event.pointerType === 'touch') resetPointer();
    renderer.invalidate();
  });
  surface.addEventListener('pointercancel', resetPointer);
  surface.addEventListener('pointerleave', resetPointer);
}

document.addEventListener('pointerup', (event) => {
  const control = event.target instanceof Element
    ? event.target.closest('.icon-button, .primary-button, .secondary-button, .dashboard-tab, .journal-tab, .target-tab')
    : null;
  if (control) replayClass(control, 'is-releasing');
});

function ensureSelectionLens(container) {
  if (!container) return null;
  let lens = container.querySelector(':scope > .selection-lens');
  if (!lens) {
    lens = document.createElement('span');
    lens.className = 'selection-lens';
    lens.setAttribute('aria-hidden', 'true');
    container.prepend(lens);
  }
  return lens;
}

function updateSelectionLens(container, activeControl) {
  const lens = ensureSelectionLens(container);
  if (!lens || !activeControl || container.offsetParent === null) return;
  const containerRect = container.getBoundingClientRect();
  const controlRect = activeControl.getBoundingClientRect();
  lens.style.setProperty('--lens-x', `${controlRect.left - containerRect.left + container.scrollLeft}px`);
  lens.style.setProperty('--lens-y', `${controlRect.top - containerRect.top + container.scrollTop}px`);
  lens.style.setProperty('--lens-width', `${controlRect.width}px`);
  lens.style.setProperty('--lens-height', `${controlRect.height}px`);
}

const targetTabs = $('ping-targets');
const toolTabs = document.querySelector('.tool-tabs');
const dashboardTabs = $('dashboard-tabs');

function updateAllSelectionLenses() {
  updateSelectionLens(targetTabs, targetTabs?.querySelector('.target-tab[aria-pressed="true"]'));
  updateSelectionLens(toolTabs, toolTabs?.querySelector('.journal-tab[aria-selected="true"]'));
  updateSelectionLens(dashboardTabs, dashboardTabs?.querySelector('.dashboard-tab[aria-selected="true"]'));
}

ensureSelectionLens(targetTabs);
for (const container of [targetTabs, toolTabs, dashboardTabs]) {
  container?.addEventListener('click', () => requestAnimationFrame(updateAllSelectionLenses));
  container?.addEventListener('keydown', () => requestAnimationFrame(updateAllSelectionLenses));
}

const selectionObserver = new MutationObserver(() => requestAnimationFrame(updateAllSelectionLenses));
for (const container of [targetTabs, toolTabs, dashboardTabs]) {
  if (container) selectionObserver.observe(container, { attributes: true, childList: true, subtree: true, attributeFilter: ['aria-selected', 'aria-pressed'] });
}

const dashboardControls = Array.from(document.querySelectorAll('.dashboard-tab'));
const dashboardPanels = Array.from(document.querySelectorAll('[data-dashboard-panel]'));
let activeSection = 'overview';
try {
  const savedSection = localStorage.getItem('network-section');
  if (dashboardControls.some((control) => control.dataset.section === savedSection)) activeSection = savedSection;
} catch {
  activeSection = 'overview';
}

function activateDashboardSection(section, { focus = false, animate = true } = {}) {
  if (!dashboardControls.some((control) => control.dataset.section === section)) return;
  activeSection = section;
  dashboardControls.forEach((control) => {
    const selected = control.dataset.section === section;
    control.setAttribute('aria-selected', String(selected));
    control.tabIndex = selected ? 0 : -1;
  });

  dashboardPanels.forEach((panel) => {
    const selected = panel.dataset.dashboardPanel === section;
    panel.hidden = !isDashboardPanelVisible(panel.dataset.dashboardPanel, section, mobileLayout.matches);
    if (selected && mobileLayout.matches && animate) replayClass(panel, 'is-panel-entering');
  });

  try {
    localStorage.setItem('network-section', section);
  } catch {
    // The selected section still works when storage is unavailable.
  }

  if (focus) dashboardControls.find((control) => control.dataset.section === section)?.focus();
  requestAnimationFrame(() => {
    updateAllSelectionLenses();
    renderer.invalidate();
    window.dispatchEvent(new Event('resize'));
  });
}

dashboardControls.forEach((control, index) => {
  control.addEventListener('click', () => activateDashboardSection(control.dataset.section));
  control.addEventListener('keydown', (event) => {
    let nextIndex = index;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % dashboardControls.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + dashboardControls.length) % dashboardControls.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = dashboardControls.length - 1;
    else return;
    event.preventDefault();
    activateDashboardSection(dashboardControls[nextIndex].dataset.section, { focus: true });
  });
});

const handleLayoutModeChange = () => activateDashboardSection(activeSection, { animate: false });
mobileLayout.addEventListener('change', handleLayoutModeChange);
activateDashboardSection(activeSection, { animate: false });

$('open-chart')?.addEventListener('click', () => requestAnimationFrame(() => {
  renderer.invalidate();
  queueSurfaceSampling();
}));
$('chart-dialog')?.addEventListener('close', () => renderer.invalidate());
const syncInterfaceTransition = () => requestAnimationFrame(() => {
  renderer.invalidate(reducedMotion.matches ? 0 : 460);
});
$('hide-ui')?.addEventListener('click', syncInterfaceTransition);
$('restore-ui')?.addEventListener('click', syncInterfaceTransition);

window.addEventListener('resize', () => {
  queueSurfaceSampling(true);
  requestAnimationFrame(updateAllSelectionLenses);
}, { passive: true });
window.addEventListener('scroll', () => queueSurfaceSampling(), { passive: true });
window.addEventListener('beforeunload', () => renderer.destroy(), { once: true });

requestAnimationFrame(() => {
  updateAllSelectionLenses();
  queueSurfaceSampling(true);
  renderer.invalidate();
});
