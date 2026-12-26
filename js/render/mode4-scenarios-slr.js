/**
 * Mode 4 Renderer — 4A: SSP Scenarios, Carbon Balance & Ocean Acidification/Coral Bleaching
 *                   4B: Archimedes Sea-Ice vs Land-Ice Tanks & Gulf of Thailand Shoreline
 * Strictly ZERO ctx.roundRect calls on the stage canvas (Zero Pill-Badge Rule).
 */

import { computeScenarioAtYear, computeSeaLevelRise } from '../core/physics-scenarios-slr.js?v=3';
import { getCleanLabelColors, flushCleanLabels, drawCleanLabel } from './backdrop.js?v=3';

const BUBBLE_N = 20;
const RUNOFF_N = 18;
const bubbleSeed = new Float32Array(BUBBLE_N * 2);
const runoffSeed = new Float32Array(RUNOFF_N * 2);
for (let i = 0; i < BUBBLE_N; i += 1) {
  bubbleSeed[i * 2] = (i * 0.31) % 1;
  bubbleSeed[i * 2 + 1] = (i * 0.67) % 1;
}
for (let i = 0; i < RUNOFF_N; i += 1) {
  runoffSeed[i * 2] = (i * 0.41) % 1;
  runoffSeed[i * 2 + 1] = (i * 0.59) % 1;
}

function lerpHex(hexA, hexB, t) {
  const f = Math.max(0, Math.min(1, t));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) * (1 - f) + ((b >> 16) & 255) * f);
  const g = Math.round(((a >> 8) & 255) * (1 - f) + ((b >> 8) & 255) * f);
  const bl = Math.round((a & 255) * (1 - f) + (b & 255) * f);
  return `rgb(${r},${g},${bl})`;
}

function drawTree(ctx, cx, groundY, h) {
  ctx.save();
  ctx.fillStyle = '#78350f';
  ctx.fillRect(cx - 2.5, groundY - h * 0.42, 5, h * 0.42);
  ctx.fillStyle = '#10b981';
  ctx.beginPath();
  ctx.moveTo(cx, groundY - h);
  ctx.lineTo(cx - h * 0.36, groundY - h * 0.32);
  ctx.lineTo(cx + h * 0.36, groundY - h * 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCoralBranch(ctx, baseX, baseY, height, color, thick) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = thick;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.lineTo(baseX, baseY - height * 0.52);
  ctx.lineTo(baseX - height * 0.34, baseY - height * 0.92);
  ctx.moveTo(baseX, baseY - height * 0.46);
  ctx.lineTo(baseX + height * 0.32, baseY - height * 0.88);
  ctx.moveTo(baseX - height * 0.14, baseY - height * 0.68);
  ctx.lineTo(baseX - height * 0.08, baseY - height);
  ctx.stroke();
  ctx.restore();
}

function render4ACarbonAndCoral(ctx, stageRect, state, timeSec, opts) {
  const isDark = opts.isDark !== false;
  const pal = getCleanLabelColors(isDark);
  const sc = computeScenarioAtYear(state);
  const { x, y, w, h } = stageRect;
  const narrow = w < 600;
  const anim = state.playing ? timeSec : 0.3;
  const midX = x + w * 0.48;
  const groundY = y + h * 0.72;
  const seaTopY = y + h * 0.40;
  const seaBotY = y + h * 0.86;

  // Left half: Global carbon balance (emission stacks vs forest carbon sinks sitting flush on ground)
  const landGrad = ctx.createLinearGradient(0, groundY, 0, seaBotY);
  landGrad.addColorStop(0, isDark ? '#14532d' : '#10b981');
  landGrad.addColorStop(1, isDark ? '#0b221a' : '#047857');
  ctx.fillStyle = landGrad;
  ctx.fillRect(x + 10, groundY, midX - x - 18, seaBotY - groundY);

  // Forest sink trees (number scales with forestSinkPct)
  const treeCount = sc.scenarioId === 'custom'
    ? Math.max(1, Math.round((sc.forestSinkPct / 100) * 6))
    : (sc.scenarioId === 'ssp119' ? 6 : (sc.scenarioId === 'ssp245' ? 4 : 2));
  for (let i = 0; i < treeCount; i += 1) {
    drawTree(ctx, x + 34 + i * Math.min(28, (midX - x - 110) / 5.5), groundY, 34 + (i % 2) * 8);
  }

  // Industrial stack emitting CO2 plume (right edge of left half)
  const stackX = midX - 54;
  ctx.fillStyle = isDark ? '#475569' : '#64748b';
  ctx.fillRect(stackX - 10, groundY - 46, 20, 46);
  const plumeStrength = Math.max(0.1, Math.min(1, (sc.co2Ppm - 280) / 800));
  for (let i = 0; i < 6; i += 1) {
    const t = ((anim * 0.35 + i / 6) % 1);
    const px = stackX + t * 28 + Math.sin(t * 5 + anim) * 4;
    const py = groundY - 52 - t * (groundY - y - 100);
    ctx.fillStyle = `rgba(148, 163, 184, ${((1 - t) * plumeStrength * 0.72).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(px, py, 8 + t * 14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Warming thermal column gauge inside left half
  const gx = x + 30;
  const gTop = y + 48;
  const gH = groundY - gTop - 22;
  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.12)';
  ctx.fillRect(gx, gTop, 14, gH);
  const dtFrac = Math.max(0.05, Math.min(1, sc.deltaTC / 4.8));
  const barCol = sc.deltaTC <= 1.5 ? '#10b981' : (sc.deltaTC <= 2.7 ? '#f59e0b' : '#ef4444');
  ctx.fillStyle = barCol;
  ctx.fillRect(gx, gTop + gH * (1 - dtFrac), 14, gH * dtFrac);
  // 1.5°C Paris threshold dashed line
  const p15Y = gTop + gH * (1 - 1.5 / 4.8);
  ctx.save();
  ctx.strokeStyle = '#34d399';
  ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.moveTo(gx - 6, p15Y); ctx.lineTo(gx + 26, p15Y); ctx.stroke();
  ctx.restore();

  // Right half: Ocean Acidification & Coral Reef Bleaching
  const oceanX = midX + 8;
  const oceanW = x + w - oceanX - 10;
  const oceanGrad = ctx.createLinearGradient(0, seaTopY, 0, seaBotY);
  const acidTint = Math.max(0, Math.min(1, (8.2 - sc.oceanPh) / 0.52));
  oceanGrad.addColorStop(0, lerpHex('#0ea5e9', '#0e7490', acidTint));
  oceanGrad.addColorStop(1, lerpHex('#082f49', '#1e293b', acidTint));
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(oceanX, seaTopY, oceanW, seaBotY - seaTopY);

  // Sandy seafloor
  ctx.fillStyle = isDark ? '#78716c' : '#d6d3d1';
  ctx.fillRect(oceanX, seaBotY - 18, oceanW, 18);

  // Dissolving CO2 bubbles from air into ocean (Float32Array)
  const bCount = Math.max(3, Math.round(plumeStrength * BUBBLE_N));
  for (let i = 0; i < bCount; i += 1) {
    const bx = oceanX + 16 + bubbleSeed[i * 2] * Math.max(20, oceanW - 32);
    const t = (bubbleSeed[i * 2 + 1] + anim * 0.4) % 1;
    const by = seaTopY - 22 + t * 88;
    ctx.strokeStyle = `rgba(226, 232, 240, ${(Math.sin(t * Math.PI) * 0.72).toFixed(2)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(bx, by, 3.0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Coral branches shifting smoothly from vibrant reef to bleached white skeleton
  const bleachT = Math.max(0, Math.min(1, sc.coralBleachingRiskPct / 100));
  const coralColors = [
    lerpHex('#fb7185', '#f1f5f9', bleachT),
    lerpHex('#f97316', '#e2e8f0', bleachT),
    lerpHex('#c084fc', '#f8fafc', bleachT),
    lerpHex('#34d399', '#e2e8f0', bleachT)
  ];
  for (let i = 0; i < 4; i += 1) {
    const bx = oceanX + oceanW * (0.18 + i * 0.21);
    drawCoralBranch(ctx, bx, seaBotY - 18, 40 + (i % 2) * 14, coralColors[i], 5.5);
  }

  // Pteropod / shell thickness indicator (right corner of seafloor)
  const shellR = 13;
  const shellX = oceanX + oceanW - 30;
  const shellY = seaTopY + 38;
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = Math.max(1.0, (sc.shellThicknessPct / 100) * 4.5);
  ctx.beginPath();
  ctx.arc(shellX, shellY, shellR, 0.3, Math.PI * 1.85);
  ctx.stroke();

  const fs = narrow ? 10 : 11;
  const queue = [
    { text: `${sc.labelTh} • ปี ค.ศ. ${sc.year} • CO₂ ${sc.co2Ppm} ppm • ΔT +${sc.deltaTC}°C`, sx: x + w * 0.5, sy: y + 16, priority: 1, opts: { fontSize: narrow ? 9.5 : 12, tier: 'primary' } },
    { text: '+1.5°C', sx: gx + 32, sy: p15Y, priority: 1, opts: { fontSize: 10, tier: 'secondary', align: 'left' } },
    { text: `คาร์บอนสุทธิ ${sc.netCarbonGtYr >= 0 ? '+' : ''}${sc.netCarbonGtYr} Gt/yr`, sx: (x + midX) * 0.5, sy: seaBotY + 14, priority: 1, opts: { fontSize: fs, tier: 'primary' } },
    { text: `pH น้ำทะเล ${sc.oceanPh} • ปะการังสมบูรณ์ ${sc.coralHealthPct}%`, sx: oceanX + oceanW * 0.5, sy: seaBotY + 14, priority: 1, opts: { fontSize: fs, tier: 'primary' } },
    { text: `เปลือก ${sc.shellThicknessPct}%`, sx: shellX, sy: shellY + 28, priority: 2, opts: { fontSize: 10, tier: 'primary' } },
    { text: 'CO₂ + H₂O → H₂CO₃', sx: oceanX + oceanW * 0.44, sy: seaTopY - 12, priority: 2, opts: { fontSize: narrow ? 9.5 : 10.5, tier: 'primary' } }
  ];
  flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 2, maxY: y + h - 4 }, { isDark, palette: pal, minGap: 6, dropSecondary: narrow });
  return { sc, droppedLabels: 0, pillRects: 0 };
}

function render4BArchimedesAndGulf(ctx, stageRect, state, timeSec, opts) {
  const isDark = opts.isDark !== false;
  const pal = getCleanLabelColors(isDark);
  const sc = computeScenarioAtYear(state);
  const slr = computeSeaLevelRise({ seaIceMeltPct: state.seaIceMeltPct, landIceMeltPct: state.landIceMeltPct, deltaTC: sc.deltaTC });
  const { x, y, w, h } = stageRect;
  const narrow = w < 600;
  const anim = state.playing ? timeSec : 0.3;

  // Upper half: 2 side-by-side Archimedes tanks
  const tankTop = y + 34;
  const tankH = Math.max(82, h * 0.36);
  const tankBot = tankTop + tankH;
  const tankW = Math.min(260, w * 0.39);
  const gap = Math.min(48, w * 0.08);
  const leftTankX = x + (w - (tankW * 2 + gap)) / 2;
  const rightTankX = leftTankX + tankW + gap;
  const refWaterY = tankTop + tankH * 0.56;

  const drawTankFrame = (tx) => {
    ctx.strokeStyle = isDark ? 'rgba(226, 232, 240, 0.55)' : 'rgba(15, 23, 42, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tx, tankTop);
    ctx.lineTo(tx, tankBot);
    ctx.lineTo(tx + tankW, tankBot);
    ctx.lineTo(tx + tankW, tankTop);
    ctx.stroke();
  };

  // Left tank: Floating SEA ICE (realistic ~10.5% above waterline; water pinned at refWaterY -> +0.0 mm)
  ctx.fillStyle = isDark ? '#0284c7' : '#38bdf8';
  ctx.fillRect(leftTankX + 1, refWaterY, tankW - 2, tankBot - refWaterY - 1);
  const seaIceScale = Math.max(0.18, 1 - slr.seaIceMeltPct / 108);
  const iceW = tankW * 0.46 * seaIceScale;
  const iceH = tankH * 0.34 * seaIceScale;
  ctx.fillStyle = '#f0f9ff';
  ctx.fillRect(leftTankX + (tankW - iceW) / 2, refWaterY - iceH * 0.105, iceW, iceH);
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 1;
  ctx.strokeRect(leftTankX + (tankW - iceW) / 2, refWaterY - iceH * 0.105, iceW, iceH);
  // Reference dashed line
  ctx.save();
  ctx.strokeStyle = '#34d399';
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(leftTankX - 4, refWaterY); ctx.lineTo(leftTankX + tankW + 4, refWaterY); ctx.stroke();
  ctx.restore();
  drawTankFrame(leftTankX);

  // Right tank: LAND ICE on high rock shelf + Thermal expansion -> water rises above refWaterY without submerging ice base
  const risePx = Math.min(tankH * 0.28, (slr.totalSlrMm / 1200) * (tankH * 0.28));
  const curWaterY = refWaterY - risePx;
  const shelfW = tankW * 0.34;
  const shelfY = tankTop + tankH * 0.26;
  const thermalTint = Math.max(0, Math.min(1, sc.deltaTC / 4.5));
  ctx.fillStyle = lerpHex('#0284c7', '#0f766e', thermalTint * 0.55);
  ctx.fillRect(rightTankX + 1, curWaterY, tankW - 2, tankBot - curWaterY - 1);
  // Rock shelf
  ctx.fillStyle = isDark ? '#475569' : '#64748b';
  ctx.fillRect(rightTankX + 1, shelfY, shelfW, tankBot - shelfY - 1);
  // Land ice sitting flush on rock shelf
  const landIceScale = Math.max(0.16, 1 - slr.landIceMeltPct / 112);
  const lIceW = (shelfW - 8) * landIceScale;
  const lIceH = tankH * 0.22 * landIceScale;
  ctx.fillStyle = '#e0f2fe';
  ctx.fillRect(rightTankX + 4, shelfY - lIceH, lIceW, lIceH);
  // Runoff droplets strictly stopping at curWaterY
  if (slr.landIceMeltPct > 0) {
    const rCount = Math.max(3, Math.round((slr.landIceMeltPct / 100) * RUNOFF_N));
    ctx.fillStyle = '#7dd3fc';
    for (let i = 0; i < rCount; i += 1) {
      const t = (runoffSeed[i * 2 + 1] + anim * 0.7) % 1;
      const rx = rightTankX + shelfW + 4 + runoffSeed[i * 2] * 14;
      const ry = shelfY + t * Math.max(4, curWaterY - shelfY - 2);
      ctx.beginPath(); ctx.arc(rx, ry, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Original reference dashed line
  ctx.save();
  ctx.strokeStyle = '#34d399';
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(rightTankX - 4, refWaterY); ctx.lineTo(rightTankX + tankW + 4, refWaterY); ctx.stroke();
  ctx.restore();
  drawTankFrame(rightTankX);

  // Lower half: Gulf of Thailand low-lying shoreline cross-section
  const coastTop = tankBot + Math.max(30, h * 0.09);
  const coastBot = y + h - 42;
  const coastL = x + 16;
  const coastR = x + w - 16;
  const coastW = coastR - coastL;
  const landBaseY = coastTop + (coastBot - coastTop) * 0.56;
  const seaLevelOffset = Math.min((coastBot - coastTop) * 0.42, (slr.totalSlrMm / 1200) * ((coastBot - coastTop) * 0.42));
  const gulfWaterY = landBaseY + 6 - seaLevelOffset;

  // Sea water encroaching inland along sloping shore
  ctx.fillStyle = isDark ? 'rgba(14, 165, 233, 0.72)' : 'rgba(2, 132, 199, 0.62)';
  ctx.fillRect(coastL, gulfWaterY, coastW, coastBot - gulfWaterY);

  // Gently sloping Gulf shoreline (left deep sea -> right elevated land)
  ctx.fillStyle = isDark ? '#78716c' : '#a8a29e';
  ctx.beginPath();
  ctx.moveTo(coastL, coastBot);
  ctx.lineTo(coastL, coastBot - 12);
  ctx.lineTo(coastL + coastW * 0.25, landBaseY + 10);
  ctx.lineTo(coastL + coastW * 0.65, landBaseY - 6);
  ctx.lineTo(coastR, coastTop + 12);
  ctx.lineTo(coastR, coastBot);
  ctx.closePath();
  ctx.fill();

  // Mangroves standing on shoreline (flush)
  drawTree(ctx, coastL + coastW * 0.42, landBaseY + 3, 28);
  drawTree(ctx, coastL + coastW * 0.49, landBaseY, 24);

  // Thai coastal stilt house flush on right land slope (scaled nicely for short landscape)
  const hx = coastL + coastW * 0.78;
  const hy = landBaseY - (h < 300 ? 4 : 10);
  const houseScale = h < 300 ? 0.72 : 1.0;
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(hx - 14 * houseScale, hy + 8 * houseScale); ctx.lineTo(hx - 14 * houseScale, hy - 12 * houseScale);
  ctx.moveTo(hx + 14 * houseScale, hy + 8 * houseScale); ctx.lineTo(hx + 14 * houseScale, hy - 12 * houseScale);
  ctx.stroke();
  ctx.fillStyle = isDark ? '#e2e8f0' : '#f8fafc';
  ctx.fillRect(hx - 18 * houseScale, hy - 28 * houseScale, 36 * houseScale, 16 * houseScale);
  ctx.fillStyle = '#ea580c';
  ctx.beginPath();
  ctx.moveTo(hx - 23 * houseScale, hy - 28 * houseScale);
  ctx.lineTo(hx, hy - 40 * houseScale);
  ctx.lineTo(hx + 23 * houseScale, hy - 28 * houseScale);
  ctx.closePath();
  ctx.fill();

  const fs = narrow ? 9.5 : 11;
  const queue = [
    { text: narrow ? 'น้ำแข็งทะเล: +0.0 mm' : 'น้ำแข็งในทะเล (Sea Ice): +0.0 mm', sx: leftTankX + tankW / 2, sy: tankTop - 12, priority: 1, opts: { fontSize: fs, tier: 'primary' } },
    { text: narrow ? `น้ำแข็งบก +${slr.totalSlrMm} mm` : `พืดน้ำแข็งบก + ขยายตัว: +${slr.totalSlrMm} mm`, sx: rightTankX + tankW / 2, sy: tankTop - 12, priority: 1, opts: { fontSize: fs, tier: 'primary' } },
    { text: 'หลักอาร์คิมิดีส: น้ำคงที่', sx: leftTankX + tankW / 2, sy: tankBot + 14, priority: 2, opts: { fontSize: fs - 0.5, tier: 'primary' } },
    { text: `บก +${slr.landIceContributionMm} • น้ำอุ่น +${slr.thermalExpansionMm}`, sx: rightTankX + tankW / 2, sy: tankBot + 14, priority: 2, opts: { fontSize: fs - 0.5, tier: 'primary' } },
    {
      text: narrow
        ? `อ่าวไทย: ${slr.gulfOfThailandImpact.riskLevelTh} • +${slr.totalSlrCm} cm • รุก ${slr.gulfInlandIntrusionM} m`
        : `ชายฝั่งอ่าวไทย (เสี่ยง: ${slr.gulfOfThailandImpact.riskLevelTh} • รวม +${slr.totalSlrCm} cm • รุกราว ${slr.gulfInlandIntrusionM} m)`,
      sx: x + w * 0.5,
      sy: coastBot + 12,
      priority: 1,
      opts: { fontSize: narrow ? 9.5 : 11, tier: 'primary' }
    }
  ];
  flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 2, maxY: y + h - 2 }, { isDark, palette: pal, minGap: 4, dropSecondary: false });
  return { sc, slr, droppedLabels: 0, pillRects: 0 };
}

export function renderMode4ScenariosSlr(ctx, stageRect, state, timeSec, opts = {}) {
  if (state.mode4SubView === '4B') {
    return render4BArchimedesAndGulf(ctx, stageRect, state, timeSec, opts);
  }
  return render4ACarbonAndCoral(ctx, stageRect, state, timeSec, opts);
}
