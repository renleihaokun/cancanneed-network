import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Browser-native module; these exports are DOM-free and intentionally tested in Node.
// @ts-expect-error The public JavaScript module does not ship TypeScript declarations.
import { classifySurfaceTone, computeCoverUv, isDashboardPanelVisible, normalizeSurfaceRect } from '../../public/liquid-glass.js';

describe('Liquid Glass layout helpers', () => {
  it('maps wide and tall cover images to viewport UVs', () => {
    expect(computeCoverUv(2000, 1000, 1000, 1000)).toEqual({
      offsetX: 0.25, offsetY: 0, scaleX: 0.5, scaleY: 1,
    });
    expect(computeCoverUv(1000, 2000, 1000, 500)).toEqual({
      offsetX: 0, offsetY: 0.375, scaleX: 1, scaleY: 0.25,
    });
  });

  it('normalizes DOM coordinates into bottom-left WebGL coordinates', () => {
    const rect = { left: 100, bottom: 500, width: 300, height: 200 };
    expect(normalizeSurfaceRect(rect, 1000, 800)).toEqual({
      x: 0.1, y: 0.375, width: 0.3, height: 0.25,
    });
  });

  it('shows every desktop panel and only the active mobile panel', () => {
    expect(isDashboardPanelVisible('latency', 'overview', false)).toBe(true);
    expect(isDashboardPanelVisible('latency', 'overview', true)).toBe(false);
    expect(isDashboardPanelVisible('overview', 'overview', true)).toBe(true);
  });
});

describe('Liquid Glass static assets', () => {
  it('does not reference missing SVG filter definitions', () => {
    const root = resolve(import.meta.dirname, '../..');
    const css = readFileSync(resolve(root, 'public/styles.css'), 'utf8');
    const html = readFileSync(resolve(root, 'public/index.html'), 'utf8');
    const filterIds = [...css.matchAll(/filter:\s*url\(["']?#([^"')]+)["']?\)/g)]
      .map(([, id]) => id);

    for (const id of filterIds) {
      expect(html).toContain(`id="${id}"`);
    }
  });
});

describe('Liquid Glass tone classification', () => {
  it('uses hysteresis near the threshold to avoid flicker', () => {
    const neutral = Array.from({ length: 9 }, () => ({ red: 152, green: 152, blue: 152 }));
    expect(classifySurfaceTone(neutral, 'dark').tone).toBe('dark');
  });

  it('increases the scrim for visually complex backgrounds', () => {
    const flat = Array.from({ length: 9 }, () => ({ red: 80, green: 80, blue: 80 }));
    const complex = [
      { red: 0, green: 0, blue: 0 },
      { red: 255, green: 255, blue: 255 },
      { red: 10, green: 10, blue: 10 },
      { red: 240, green: 240, blue: 240 },
    ];
    expect(classifySurfaceTone(complex).scrim).toBeGreaterThan(classifySurfaceTone(flat).scrim);
  });
});
