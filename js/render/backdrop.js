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

// =========================================================================
// SOFT PROCEDURAL FBM CLOUDS, TERRAIN STRIP & ORGANIC FOLIAGE (Node-safe)
// =========================================================================
let cachedCloudStamp = null;

function hash2c(ix, iy) {
  const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function noise2c(x, y) {
  const ix = Math.floor(x); const iy = Math.floor(y);
  const fx = x - ix; const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx); const v = fy * fy * (3 - 2 * fy);
  const a = hash2c(ix, iy); const b = hash2c(ix + 1, iy);
  const c = hash2c(ix, iy + 1); const d = hash2c(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm2c(x, y) {
  return noise2c(x, y) * 0.55 + noise2c(x * 2.1, y * 2.1) * 0.30 + noise2c(x * 4.3, y * 4.3) * 0.15;
}

export function getSoftCloudStamp() {
  if (typeof document === 'undefined') return null;
  if (cachedCloudStamp) return cachedCloudStamp;
  const sz = 96;
  const c = document.createElement('canvas');
  c.width = sz; c.height = sz;
  const octx = c.getContext('2d');
  if (!octx) return null;
  const img = octx.createImageData(sz, sz);
  const d = img.data;
  const half = sz * 0.5;
  for (let y = 0; y < sz; y += 1) {
    for (let x = 0; x < sz; x += 1) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r = Math.hypot(dx, dy);
      if (r >= 1) continue;
      const n = fbm2c(dx * 2.5 + 4.1, dy * 2.5 + 2.7);
      const t = Math.max(0, Math.min(1, (0.96 - (r + (0.45 - n) * 0.36)) / 0.65));
      const a = t * t * (3 - 2 * t);
      const shade = Math.max(0.56, Math.min(1.0, 0.86 + (n - 0.5) * 0.25 - dy * 0.18));
      const idx = (y * sz + x) * 4;
      d[idx] = Math.round(255 * shade);
      d[idx + 1] = Math.round(255 * shade);
      d[idx + 2] = Math.round(255 * Math.min(1, shade + 0.03));
      d[idx + 3] = Math.round(a * 228);
    }
  }
  octx.putImageData(img, 0, 0);
  cachedCloudStamp = c;
  return c;
}

export function drawSoftFbmCloud(ctx, x, y, w, h, isDark = true, opacity = 0.92) {
  const stamp = getSoftCloudStamp();
  const baseY = y + h * 0.86;
  ctx.save();
  ctx.globalAlpha = opacity;
  if (stamp && typeof ctx.drawImage === 'function') {
    for (let i = 0; i < 9; i += 1) {
      const u = (i / 8) - 0.5;
      const lift = (1 - Math.abs(u) * 1.45) * 0.28 + (i % 3) * 0.05;
      const px = x + w * (0.5 + u * 0.72);
      const py = baseY - h * (0.34 + Math.max(0, lift));
      const pw = w * (0.38 + (i % 3) * 0.08);
      const ph = h * 0.76;
      ctx.globalAlpha = opacity * (isDark ? 0.64 : 0.76);
      ctx.drawImage(stamp, px - pw * 0.5, py - ph * 0.5, pw, ph);
    }
  } else {
    const grad = ctx.createLinearGradient(x, y, x, baseY);
    grad.addColorStop(0, isDark ? 'rgba(226,232,240,0.9)' : 'rgba(255,255,255,0.98)');
    grad.addColorStop(1, isDark ? 'rgba(71,85,105,0.78)' : 'rgba(148,163,184,0.88)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.08, baseY);
    ctx.bezierCurveTo(x - w * 0.02, baseY, x + w * 0.10, y + h * 0.20, x + w * 0.36, y + h * 0.16);
    ctx.bezierCurveTo(x + w * 0.58, y - h * 0.06, x + w * 0.88, y + h * 0.18, x + w * 0.92, baseY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawSoftFbmCirrus(ctx, x, y, w, h, isDark = true, opacity = 0.72) {
  const stamp = getSoftCloudStamp();
  ctx.save();
  if (stamp && typeof ctx.drawImage === 'function') {
    for (let i = 0; i < 7; i += 1) {
      const u = (i / 6) - 0.5;
      const px = x + w * (0.5 + u * 0.78);
      const py = y + h * 0.5 + Math.sin(u * 3.0) * h * 0.22;
      ctx.globalAlpha = opacity * (isDark ? 0.52 : 0.42) * (1 - Math.abs(u) * 0.65);
      ctx.drawImage(stamp, px - w * 0.26, py - h * 0.42, w * 0.52, h * 0.84);
    }
  } else {
    const c = isDark ? '224,242,254' : '148,163,184';
    ctx.fillStyle = `rgba(${c},${(opacity * 0.6).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.65);
    ctx.bezierCurveTo(x + w * 0.3, y + h * 0.1, x + w * 0.7, y + h * 0.1, x + w, y + h * 0.38);
    ctx.bezierCurveTo(x + w * 0.65, y + h * 0.6, x + w * 0.3, y + h * 0.85, x, y + h * 0.65);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawFbmTerrainStrip(ctx, x, groundY, w, bottomY, albedo = 0.13, isDark = true) {
  const gGrad = ctx.createLinearGradient(0, groundY, 0, bottomY);
  if (albedo >= 0.55) {
    gGrad.addColorStop(0, '#e2e8f0');
    gGrad.addColorStop(1, '#94a3b8');
  } else if (albedo >= 0.28) {
    gGrad.addColorStop(0, '#d97706');
    gGrad.addColorStop(1, '#78350f');
  } else {
    gGrad.addColorStop(0, isDark ? '#0b6e4f' : '#10b981');
    gGrad.addColorStop(0.35, isDark ? '#064e3b' : '#059669');
    gGrad.addColorStop(1, isDark ? '#0b1e1b' : '#065f46');
  }
  ctx.save();
  ctx.fillStyle = gGrad;
  ctx.fillRect(x, groundY, w, bottomY - groundY);

  // Subtle multi-ridge FBM horizon silhouette beneath the exact contact plane groundY
  ctx.fillStyle = albedo >= 0.55
    ? 'rgba(255,255,255,0.22)'
    : (albedo >= 0.28 ? 'rgba(120,53,15,0.22)' : (isDark ? 'rgba(4,47,36,0.38)' : 'rgba(6,95,70,0.18)'));
  ctx.beginPath();
  ctx.moveTo(x, groundY + (bottomY - groundY) * 0.45);
  const steps = 28;
  for (let i = 0; i <= steps; i += 1) {
    const f = i / steps;
    const ridge = (fbm2c(f * 6.5 + 1.3, 0.8) - 0.5) * Math.min(10, (bottomY - groundY) * 0.28);
    ctx.lineTo(x + f * w, groundY + 4 + ridge);
  }
  ctx.lineTo(x + w, bottomY);
  ctx.lineTo(x, bottomY);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.28)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, groundY);
  ctx.lineTo(x + w, groundY);
  ctx.stroke();
  ctx.restore();
}

export function drawOrganicFoliageCluster(ctx, cx, groundY, h, isDark = true) {
  ctx.save();
  // Grounded tapered trunk
  ctx.fillStyle = isDark ? '#5c4033' : '#78350f';
  ctx.fillRect(cx - 2, groundY - h * 0.44, 4, h * 0.44);
  const stamp = getSoftCloudStamp();
  if (stamp && typeof ctx.drawImage === 'function') {
    const lobes = [[-0.22, -0.52, 0.58], [0.20, -0.50, 0.54], [0.0, -0.74, 0.66]];
    for (let i = 0; i < lobes.length; i += 1) {
      const [ox, oy, sc] = lobes[i];
      ctx.save();
      ctx.globalAlpha = 0.90;
      ctx.fillStyle = i === 2 ? '#16a34a' : '#15803d';
      ctx.beginPath();
      ctx.ellipse(cx + ox * h, groundY + oy * h, h * sc * 0.42, h * sc * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else {
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.ellipse(cx - h * 0.14, groundY - h * 0.50, h * 0.24, h * 0.18, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + h * 0.16, groundY - h * 0.48, h * 0.22, h * 0.17, 0, 0, Math.PI * 2);
    ctx.ellipse(cx, groundY - h * 0.68, h * 0.28, h * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
