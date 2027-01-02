/**
 * Mode 3 Renderer — 3A: Ice-Albedo, Water Vapor & Permafrost Feedbacks | 3B: Low Clouds vs High Cirrus
 * Strictly ZERO ctx.roundRect calls on the stage canvas (Zero Pill-Badge Rule).
 * Uses Float32Array particle pools & Bezier natural clouds (no isolated circles).
 */

import { computeFeedbackSystem, computeCloudRadiativeEffect } from '../core/physics-feedbacks.js?v=47';
import { getCleanLabelColors, flushCleanLabels, drawCleanLabel, drawSoftFbmCloud, drawSoftFbmCirrus, drawFbmTerrainStrip } from './backdrop.js?v=47';
import { renderClimateFeedbackDiorama3D } from '../../share/realworld/climate-diorama-engine.js?v=13';

const VAPOR_N = 28;
const CH4_N = 22;
const vaporSeed = new Float32Array(VAPOR_N * 2);
const ch4Seed = new Float32Array(CH4_N * 2);
for (let i = 0; i < VAPOR_N; i += 1) {
  vaporSeed[i * 2] = (i * 0.37) % 1;
  vaporSeed[i * 2 + 1] = (i * 0.61) % 1;
}
for (let i = 0; i < CH4_N; i += 1) {
  ch4Seed[i * 2] = (i * 0.43) % 1;
  ch4Seed[i * 2 + 1] = (i * 0.71) % 1;
}

function drawArrow(ctx, x1, y1, x2, y2, width, color, dashed = false) {
  if (width <= 0.4) return;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.max(6, Math.min(13, width * 0.85 + 4));
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'butt';
  if (dashed) ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - ux * head * 0.6, y2 - uy * head * 0.6);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - ux * head - uy * head * 0.6, y2 - uy * head + ux * head * 0.6);
  ctx.lineTo(x2 - ux * head + uy * head * 0.6, y2 - uy * head - ux * head * 0.6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFluffyLowCloud(ctx, x, y, w, h, isDark, opacity = 0.92) {
  const baseY = y + h * 0.86;
  ctx.save();
  ctx.globalAlpha = opacity;
  const grad = ctx.createLinearGradient(x, y, x, baseY);
  if (isDark) {
    grad.addColorStop(0, '#e2e8f0');
    grad.addColorStop(0.58, '#94a3b8');
    grad.addColorStop(1, '#475569');
  } else {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.66, '#e2e8f0');
    grad.addColorStop(1, '#94a3b8');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.06, baseY);
  ctx.bezierCurveTo(x - w * 0.02, baseY, x - w * 0.02, y + h * 0.42, x + w * 0.18, y + h * 0.36);
  ctx.bezierCurveTo(x + w * 0.24, y - h * 0.02, x + w * 0.46, y - h * 0.06, x + w * 0.54, y + h * 0.22);
  ctx.bezierCurveTo(x + w * 0.68, y + h * 0.04, x + w * 0.90, y + h * 0.18, x + w * 0.92, y + h * 0.52);
  ctx.bezierCurveTo(x + w * 1.02, baseY, x + w * 0.95, baseY, x + w * 0.90, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.25)' : 'rgba(71,85,105,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function drawCirrusRibbon(ctx, x, y, w, h, isDark, opacity = 0.72) {
  ctx.save();
  ctx.globalAlpha = opacity;
  const grad = ctx.createLinearGradient(x, y, x + w, y + h * 0.4);
  const c = isDark ? '224, 242, 254' : '148, 163, 184';
  grad.addColorStop(0, `rgba(${c}, 0.05)`);
  grad.addColorStop(0.28, `rgba(${c}, 0.78)`);
  grad.addColorStop(0.68, `rgba(${c}, 0.60)`);
  grad.addColorStop(1, `rgba(${c}, 0.08)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.68);
  ctx.bezierCurveTo(x + w * 0.22, y + h * 0.12, x + w * 0.52, y + h * 0.06, x + w, y + h * 0.30);
  ctx.bezierCurveTo(x + w * 0.72, y + h * 0.56, x + w * 0.40, y + h * 0.42, x + w * 0.16, y + h * 0.92);
  ctx.bezierCurveTo(x + w * 0.08, y + h * 0.92, x, y + h * 0.78, x, y + h * 0.68);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = isDark ? 'rgba(186, 230, 253, 0.52)' : 'rgba(56, 189, 248, 0.42)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();
}

function render3AFeedbackScene(ctx, stageRect, state, timeSec, opts) {
  const isDark = opts.isDark !== false;
  const pal = getCleanLabelColors(isDark);
  const fb = computeFeedbackSystem(state);
  const { x, y, w, h } = stageRect;
  const narrow = w < 600;
  const anim = state.playing ? timeSec : 0.35;

  // WebGL2 3D Polar Ice-Albedo / Water Vapor / Permafrost Diorama (graceful 2D fallback in Node)
  const dio = opts.preferDiagram2D ? { rendered: false } : renderClimateFeedbackDiorama3D(ctx, { x, y: y + 20, w, h: Math.max(100, h - 26) }, fb, opts.camera3d || {}, anim, { isDark, dpr: opts.dpr || 1 });
  if (dio.rendered) {
    const a = dio.anchors;
    const fs = narrow ? 9.5 : 11;
    const ampLabel = fb.gainFactor < 1.0 ? 'ΔT รวมป้อนกลับต้านสุทธิ' : 'ΔT รวมป้อนกลับเสริม';
    const queue = [
      { text: `ΔT เฉพาะ Planck: +${fb.noFeedbackDeltaTC}°C  |  ${ampLabel}: +${fb.equilibriumDeltaTC}°C  |  ตัวคูณขยาย: ${fb.gainFactor}× (ลากหมุนได้)`, sx: x + w * 0.5, sy: y + 13, priority: 1, opts: { fontSize: narrow ? 9.0 : 11.4, tier: 'primary' } }
    ];
    if (a.ice.visible) queue.push({ text: `น้ำแข็ง–อัลบีโด (${fb.enableIceAlbedo ? `${fb.iceExtentPct}%` : 'ปิด'})`, sx: a.ice.sx, sy: a.ice.sy, priority: 1, opts: { fontSize: fs, tier: 'primary' } });
    if (a.ocean.visible) queue.push({ text: `ไอน้ำ (${fb.enableWaterVapor ? `${fb.vaporDensityPct}%` : 'ปิด'})`, sx: a.ocean.sx, sy: a.ocean.sy, priority: 1, opts: { fontSize: fs, tier: 'primary' } });
    if (a.tundra.visible) queue.push({ text: `เพอร์มาฟรอสต์ละลาย ${fb.enablePermafrost ? `${fb.permafrostThawPct}%` : '(ปิด)'}`, sx: a.tundra.sx, sy: a.tundra.sy, priority: 1, opts: { fontSize: fs, tier: 'primary' } });
    if (a.planck.visible) queue.push({ text: `Planck σT⁴`, sx: a.planck.sx, sy: a.planck.sy, priority: 2, opts: { color: isDark ? '#fca5a5' : '#b91c1c', fontSize: 10, weight: '600', tier: 'primary' } });
    if (fb.enablePermafrost && fb.permafrostThawPct > 0 && a.ch4.visible) {
      queue.push({ text: 'CH₄', sx: a.ch4.sx, sy: a.ch4.sy, priority: 2, opts: { color: isDark ? '#d8b4fe' : '#6b21a8', fontSize: 10, weight: '700', tier: 'primary' } });
    }
    flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 2, maxY: y + h - 4 }, { isDark, palette: pal, minGap: 6, dropSecondary: narrow });
    return { fb, droppedLabels: 0, pillRects: 0 };
  }

  const skyTop = y + 26;
  const horizonY = y + h * 0.64;
  const bottomY = y + h * 0.88;
  const iceZoneEnd = x + w * 0.34;
  const oceanZoneEnd = x + w * 0.67;

  // Sky gradient
  const sg = ctx.createLinearGradient(0, skyTop, 0, horizonY);
  sg.addColorStop(0, isDark ? 'rgba(6, 11, 25, 0.22)' : 'rgba(186, 230, 253, 0.38)');
  sg.addColorStop(1, isDark ? 'rgba(15, 42, 56, 0.36)' : 'rgba(224, 242, 254, 0.55)');
  ctx.fillStyle = sg;
  ctx.fillRect(x, skyTop, w, horizonY - skyTop);

  // Dark absorbing ocean (left + center)
  const oceanGrad = ctx.createLinearGradient(0, horizonY, 0, bottomY);
  oceanGrad.addColorStop(0, isDark ? '#0369a1' : '#0284c7');
  oceanGrad.addColorStop(1, isDark ? '#082f49' : '#075985');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(x, horizonY, oceanZoneEnd - x, bottomY - horizonY);

  // Polar ice shelf & sea ice dynamically shrinking/expanding with iceExtentPct
  const iceFrac = fb.enableIceAlbedo ? fb.iceExtentPct / 100 : 0.72;
  const seaIceW = Math.max(24, (oceanZoneEnd - x) * 0.72 * iceFrac);
  const iceH = Math.max(12, Math.min(24, h * 0.048));
  // Continental polar ice cap (anchor flush on water)
  ctx.fillStyle = isDark ? '#e0f2fe' : '#f1f5f9';
  ctx.beginPath();
  ctx.moveTo(x, horizonY - iceH * 1.45);
  ctx.lineTo(x + Math.min(w * 0.14, seaIceW * 0.55), horizonY - iceH * 1.25);
  ctx.lineTo(x + seaIceW * 0.92, horizonY - 2);
  ctx.lineTo(x + seaIceW, horizonY + 8);
  ctx.lineTo(x, horizonY + 10);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Tundra & Permafrost subsurface cross-section (right third)
  const tundraX = oceanZoneEnd;
  const tundraW = x + w - tundraX;
  const activeLayerH = Math.max(8, (bottomY - horizonY) * (0.14 + (fb.permafrostThawPct / 100) * 0.44));
  // Active thawed dark soil layer (flush at horizonY)
  ctx.fillStyle = isDark ? '#5c4033' : '#85583a';
  ctx.fillRect(tundraX, horizonY, tundraW, activeLayerH);
  // Frozen permafrost layer beneath
  const pfGrad = ctx.createLinearGradient(0, horizonY + activeLayerH, 0, bottomY);
  pfGrad.addColorStop(0, isDark ? '#38bdf8' : '#7dd3fc');
  pfGrad.addColorStop(1, isDark ? '#1e3a5f' : '#0284c7');
  ctx.fillStyle = pfGrad;
  ctx.fillRect(tundraX, horizonY + activeLayerH, tundraW, bottomY - (horizonY + activeLayerH));
  // Green/brown moss rim on top of tundra
  ctx.fillStyle = fb.permafrostThawPct > 45 ? '#65a30d' : '#10b981';
  ctx.fillRect(tundraX, horizonY - 3, tundraW, 5);

  // 1. Ice-Albedo solar reflection vs dark ocean absorption
  const swInX = x + Math.min(iceZoneEnd - x - 18, seaIceW * 0.65);
  const reflectW = Math.max(2, 2 + (iceFrac * 8));
  drawArrow(ctx, swInX - 30, skyTop + 18, swInX, horizonY - iceH * 0.5, 5, '#f59e0b');
  drawArrow(ctx, swInX, horizonY - iceH * 0.5, swInX + 36, skyTop + 18, reflectW, '#fde047');

  // Dark open water absorbing sunlight
  const darkWaterX = Math.max(x + seaIceW + 18, (x + oceanZoneEnd) * 0.62);
  if (darkWaterX < oceanZoneEnd - 12) {
    drawArrow(ctx, darkWaterX - 18, skyTop + 26, darkWaterX, horizonY, 5.5, '#f59e0b');
  }

  // 2. Water vapor evaporation particles (Float32Array)
  if (fb.enableWaterVapor) {
    const vCount = Math.max(4, Math.round((fb.vaporDensityPct / 100) * VAPOR_N));
    ctx.save();
    for (let i = 0; i < vCount; i += 1) {
      const px = (x + w * 0.36) + vaporSeed[i * 2] * (w * 0.28);
      const t = (vaporSeed[i * 2 + 1] + anim * 0.28) % 1;
      const py = horizonY - 6 - t * (horizonY - skyTop - 36);
      const alpha = Math.sin(t * Math.PI) * 0.72;
      ctx.fillStyle = `rgba(125, 211, 252, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(px + Math.sin(anim * 2 + i) * 3, py, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Trapped LW back-radiation arrow over humid ocean
    drawArrow(ctx, x + w * 0.52, skyTop + 42, x + w * 0.52, horizonY - 6, 3.2, 'rgba(249, 115, 22, 0.78)', true);
  }

  // 3. Permafrost CH4 bubbles (Float32Array)
  if (fb.enablePermafrost && fb.permafrostThawPct > 0) {
    const cCount = Math.max(3, Math.round((fb.permafrostThawPct / 100) * CH4_N));
    ctx.save();
    for (let i = 0; i < cCount; i += 1) {
      const px = tundraX + 14 + ch4Seed[i * 2] * Math.max(20, tundraW - 28);
      const t = (ch4Seed[i * 2 + 1] + anim * 0.32) % 1;
      const py = horizonY - 4 - t * (horizonY - skyTop - 44);
      const alpha = Math.sin(t * Math.PI) * 0.85;
      ctx.strokeStyle = `rgba(192, 132, 252, ${alpha.toFixed(2)})`;
      ctx.fillStyle = `rgba(168, 85, 247, ${(alpha * 0.45).toFixed(2)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px + Math.cos(anim * 3 + i) * 3, py, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Planck stabilizing LW outgoing arrow (σT⁴) on far right
  const planckW = fb.enablePlanck ? Math.max(3, Math.min(13, 4.5 + (fb.planckEmissionScale - 1) * 90)) : 2.2;
  const planckX = x + w * 0.88;
  drawArrow(ctx, planckX, horizonY - 4, planckX, skyTop + 12, planckW, fb.enablePlanck ? '#ef4444' : 'rgba(239,68,68,0.35)');

  // Clean frameless halo labels
  const fs = narrow ? 10 : 11;
  const ampLabel = fb.gainFactor < 1.0 ? 'ΔT รวมป้อนกลับต้านสุทธิ' : 'ΔT รวมป้อนกลับเสริม';
  const queue = [
    { text: `น้ำแข็ง–อัลบีโด (${fb.enableIceAlbedo ? `น้ำแข็ง ${fb.iceExtentPct}%` : 'ปิด'})`, sx: x + w * 0.17, sy: bottomY + 14, priority: 1, opts: { fontSize: fs, tier: 'primary' } },
    { text: `ไอน้ำ (${fb.enableWaterVapor ? `${fb.vaporDensityPct}%` : 'ปิด'})`, sx: x + w * 0.50, sy: bottomY + 14, priority: 1, opts: { fontSize: fs, tier: 'primary' } },
    { text: `เพอร์มาฟรอสต์ละลาย ${fb.enablePermafrost ? `${fb.permafrostThawPct}%` : '(ปิด)'}`, sx: tundraX + tundraW * 0.5, sy: bottomY + 14, priority: 1, opts: { fontSize: fs, tier: 'primary' } },
    { text: `Planck σT⁴ (${fb.enablePlanck ? 'ต้านหลัก' : 'ลดทอน'})`, sx: planckX - 6, sy: skyTop + 34, priority: 1, opts: { fontSize: fs - 0.5, tier: 'primary', align: 'right' } },
    { text: `ΔT เฉพาะ Planck: +${fb.noFeedbackDeltaTC}°C  |  ${ampLabel}: +${fb.equilibriumDeltaTC}°C  |  ตัวคูณขยาย: ${fb.gainFactor}×`, sx: x + w * 0.5, sy: y + 14, priority: 1, opts: { fontSize: narrow ? 9.5 : 12, tier: 'primary' } }
  ];
  flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 2, maxY: y + h - 4 }, { isDark, palette: pal, minGap: 6, dropSecondary: narrow });
  return { fb, droppedLabels: 0, pillRects: 0 };
}

function render3BCloudsComparison(ctx, stageRect, state, opts) {
  const isDark = opts.isDark !== false;
  const pal = getCleanLabelColors(isDark);
  const c = computeCloudRadiativeEffect({ lowCloudPct: state.lowCloudPct, highCirrusPct: state.highCirrusPct });
  const { x, y, w, h } = stageRect;
  const narrow = w < 600;
  const midX = x + w * 0.5;
  const topY = y + 32;
  const groundY = y + h * (h < 300 ? 0.68 : 0.76);
  const alt12Y = topY + 14; // 12 km
  const alt9Y = alt12Y + (groundY - alt12Y) * 0.25; // 9 km cirrus
  const alt2Y = alt12Y + (groundY - alt12Y) * 0.78; // 1-2 km low cloud

  // Atmospheric gradient backdrop
  const bg = ctx.createLinearGradient(0, topY, 0, groundY);
  bg.addColorStop(0, isDark ? 'rgba(6, 11, 25, 0.25)' : 'rgba(186, 230, 253, 0.35)');
  bg.addColorStop(1, isDark ? 'rgba(6, 78, 59, 0.20)' : 'rgba(224, 242, 254, 0.55)');
  ctx.fillStyle = bg;
  ctx.fillRect(x, topY, w, groundY - topY);

  // Center divider line (stops cleanly at groundY)
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.35)' : 'rgba(71, 85, 105, 0.35)';
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(midX, topY);
  ctx.lineTo(midX, groundY);
  ctx.stroke();
  ctx.restore();

  // Shared altitude guide lines
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(15, 23, 42, 0.12)';
  ctx.lineWidth = 1;
  [alt9Y, alt2Y].forEach((gy) => {
    ctx.beginPath(); ctx.moveTo(x + 10, gy); ctx.lineTo(x + w - 10, gy); ctx.stroke();
  });
  ctx.restore();

  // Ground strip (FBM terrain horizon)
  drawFbmTerrainStrip(ctx, x, groundY, w, groundY + Math.max(12, Math.min(24, h * 0.06)), 0.13, isDark);

  // Left column: Low Cumulus/Stratocumulus (1-2 km) -> strong SW reflection -> NET COOLING
  const lx = x + w * 0.25;
  const lowW = Math.min(w * 0.36, 180) * Math.max(0.45, 0.45 + c.lowCloudPct / 155);
  const lowH = Math.max(28, Math.min(54, h * 0.12));
  const lowTop = alt2Y - lowH * 0.7;
  const lowSwRef = Math.max(2, (Math.abs(c.lowCloud.swWm2) / 14) * 11);
  drawArrow(ctx, lx - 34, topY + 12, lx - 12, lowTop + 4, 6.5, '#f59e0b');
  drawArrow(ctx, lx - 12, lowTop + 4, lx + 24, topY + 12, lowSwRef, '#fde047');
  drawArrow(ctx, lx + 28, groundY, lx + 28, lowTop + lowH * 0.85, 3, '#ef4444', true);
  drawArrow(ctx, lx + 38, lowTop + lowH * 0.85, lx + 38, groundY, 2.5, '#fb923c', true);
  drawSoftFbmCloud(ctx, lx - lowW / 2, lowTop, lowW, lowH, isDark, Math.max(0.35, c.lowCloudPct / 100));

  // Right column: High Cirrus (9-12 km) -> transmits SW, traps LW -> NET WARMING
  const rx = x + w * 0.75;
  const cirW = Math.min(w * 0.38, 195);
  const cirH = Math.max(16, Math.min(30, h * 0.065));
  const cirY = alt9Y - cirH * 0.5;
  const cirTrapped = Math.max(2, (c.highCirrus.lwWm2 / 11.5) * 10);
  drawArrow(ctx, rx - 30, topY + 12, rx - 10, groundY, 5.8, '#f59e0b'); // SW passes straight through!
  drawArrow(ctx, rx + 18, groundY, rx + 18, cirY + cirH * 0.7, 4.8, '#ef4444'); // Surface LW rises
  drawArrow(ctx, rx + 32, cirY + cirH * 0.7, rx + 32, groundY, cirTrapped, '#fb923c'); // Trapped back-rad
  drawArrow(ctx, rx + 18, cirY, rx + 18, topY + 10, 2.0, 'rgba(239,68,68,0.55)', true); // Cold top emits little
  drawSoftFbmCirrus(ctx, rx - cirW * 0.5, cirY, cirW, cirH, isDark, Math.max(0.25, c.highCirrusPct / 100));
  if (c.highCirrusPct > 45) {
    drawSoftFbmCirrus(ctx, rx - cirW * 0.38, cirY + 14, cirW * 0.76, cirH * 0.8, isDark, Math.max(0.2, c.highCirrusPct / 130));
  }

  const fs = narrow ? 9.5 : 11;
  const labelY1 = groundY + (h < 300 ? 32 : 38);
  const labelY2 = labelY1 + 16;
  const queue = [
    { text: narrow ? 'เมฆต่ำ (1–2 km)' : 'เมฆชั้นต่ำ (1–2 km คิวมูลัส)', sx: lx, sy: y + 14, priority: 1, opts: { fontSize: fs, tier: 'primary' } },
    { text: narrow ? 'เซอร์รัส (9–12 km)' : 'เมฆชั้นสูง (9–12 km เซอร์รัส)', sx: rx, sy: y + 14, priority: 1, opts: { fontSize: fs, tier: 'primary' } },
    { text: `สุทธิ ${c.lowCloud.netWm2} W/m² (เย็นลง)`, sx: lx, sy: labelY1, priority: 1, opts: { fontSize: fs, tier: 'primary' } },
    { text: `สุทธิ +${c.highCirrus.netWm2} W/m² (อุ่นขึ้น)`, sx: rx, sy: labelY1, priority: 1, opts: { fontSize: fs, tier: 'primary' } },
    { text: `ผลรวมสุทธิของเมฆ: ${c.combinedNetWm2 >= 0 ? '+' : ''}${c.combinedNetWm2} W/m²`, sx: midX, sy: Math.min(y + h - 8, labelY2), priority: 1, opts: { fontSize: narrow ? 10 : 11.5, tier: 'primary' } }
  ];
  flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 2, maxY: y + h - 2 }, { isDark, palette: pal, minGap: 6, dropSecondary: false });
  return { cloud: c, droppedLabels: 0, pillRects: 0 };
}

export function renderMode3Feedbacks(ctx, stageRect, state, timeSec, opts = {}) {
  if (state.mode3SubView === '3B') {
    return render3BCloudsComparison(ctx, stageRect, state, opts);
  }
  return render3AFeedbackScene(ctx, stageRect, state, timeSec, opts);
}
