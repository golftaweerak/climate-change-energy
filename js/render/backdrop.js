/**
 * Offscreen Canvas Static Backdrop Cache + Re-export of shared Zero Pill-Badge label helpers.
 * Relative path to share/ from js/render/ is ../../share/
 */

export {
  getCleanLabelColors,
  measureCleanLabel,
  labelCollisionGuard,
  drawCleanLabel,
  flushCleanLabels
} from '../../share/canvas-labels.js?v=10';

export function getDefaultLayerVisibility(viewportW = 1280, viewportH = 800) {
  const isPortraitMobile = viewportW <= 640 && viewportH > viewportW;
  return {
    showSecondaryLabels: !isPortraitMobile,
    showValues: true,
    showBackRadiation: true,
    showGrid: true
  };
}

let cachedBackdrop = null;
let cachedKey = '';

export function drawStaticBackdrop(ctx, width, height, isDark = true, dpr = 1) {
  const key = `${width}x${height}@${dpr}:${isDark ? 'd' : 'l'}`;
  if (!cachedBackdrop || cachedKey !== key) {
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(width * dpr));
    off.height = Math.max(1, Math.round(height * dpr));
    const octx = off.getContext('2d');
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bg = octx.createLinearGradient(0, 0, 0, height);
    if (isDark) {
      bg.addColorStop(0, '#040914');
      bg.addColorStop(0.55, '#071222');
      bg.addColorStop(1, '#091a1c');
    } else {
      bg.addColorStop(0, '#edf5fb');
      bg.addColorStop(0.6, '#f6fafc');
      bg.addColorStop(1, '#eef7f4');
    }
    octx.fillStyle = bg;
    octx.fillRect(0, 0, width, height);

    // Subtle scientific dot grid
    octx.fillStyle = isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.06)';
    const step = 44;
    for (let x = 22; x < width; x += step) {
      for (let y = 22; y < height; y += step) {
        octx.fillRect(x, y, 1.4, 1.4);
      }
    }

    // Gentle corner ambient tint (emerald + warm solar hint)
    const g1 = octx.createRadialGradient(width * 0.14, height * 0.16, 10, width * 0.14, height * 0.16, Math.max(width, height) * 0.42);
    g1.addColorStop(0, isDark ? 'rgba(245, 158, 11, 0.07)' : 'rgba(245, 158, 11, 0.06)');
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = g1;
    octx.fillRect(0, 0, width, height);

    const g2 = octx.createRadialGradient(width * 0.85, height * 0.82, 10, width * 0.85, height * 0.82, Math.max(width, height) * 0.45);
    g2.addColorStop(0, isDark ? 'rgba(16, 185, 129, 0.09)' : 'rgba(5, 150, 105, 0.06)');
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = g2;
    octx.fillRect(0, 0, width, height);

    cachedBackdrop = off;
    cachedKey = key;
  }
  ctx.drawImage(cachedBackdrop, 0, 0, width, height);
}
