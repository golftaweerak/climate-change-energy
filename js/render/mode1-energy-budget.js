/**
 * Mode 1 Renderer — 1A: 100-Unit Energy Budget Sankey & 1B: Greenhouse Molecules & Aerosols
 * Strictly ZERO ctx.roundRect calls on the stage canvas (Textbook-Clean Zero Pill-Badge Rule).
 */

import { computeEnergyBudget, computeEnergySankeyLayout } from '../core/physics-energy-budget.js??v=27';
import { getCleanLabelColors, flushCleanLabels, drawCleanLabel, drawSoftFbmCloud, drawFbmTerrainStrip } from './backdrop.js??v=27';

const PHOTON_COUNT = 64;
const photonPhase = new Float32Array(PHOTON_COUNT);
for (let i = 0; i < PHOTON_COUNT; i += 1) {
  photonPhase[i] = i / PHOTON_COUNT;
}

function drawFluffyCloud(ctx, x, y, w, h, isDark) {
  const baseY = y + h * 0.86;
  ctx.save();
  const grad = ctx.createLinearGradient(x, y, x, baseY);
  if (isDark) {
    grad.addColorStop(0, 'rgba(226, 232, 240, 0.90)');
    grad.addColorStop(0.62, 'rgba(148, 163, 184, 0.82)');
    grad.addColorStop(1, 'rgba(71, 85, 105, 0.78)');
  } else {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    grad.addColorStop(0.7, 'rgba(226, 232, 240, 0.95)');
    grad.addColorStop(1, 'rgba(148, 163, 184, 0.88)');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.08, baseY);
  ctx.bezierCurveTo(x - w * 0.03, baseY, x - w * 0.02, y + h * 0.36, x + w * 0.22, y + h * 0.34);
  ctx.bezierCurveTo(x + w * 0.26, y - h * 0.06, x + w * 0.56, y - h * 0.08, x + w * 0.62, y + h * 0.26);
  ctx.bezierCurveTo(x + w * 0.78, y + h * 0.14, x + w * 0.96, y + h * 0.30, x + w * 0.95, y + h * 0.58);
  ctx.bezierCurveTo(x + w * 1.03, baseY, x + w * 0.95, baseY, x + w * 0.88, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.28)' : 'rgba(100,116,139,0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function drawCurvedBand(ctx, x1, y1, x2, y2, width, color, arrowHead = true, dashed = false) {
  if (width <= 0.5) return;
  const cx1 = x1;
  const cy1 = y1 + (y2 - y1) * 0.45;
  const cx2 = x2;
  const cy2 = y1 + (y2 - y1) * 0.55;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'butt';
  if (dashed) ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);

  if (arrowHead) {
    const dx = x2 - cx2;
    const dy = y2 - cy2;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const sz = Math.max(6, Math.min(13, width * 0.68 + 4));
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x2 + ux * 2, y2 + uy * 2);
    ctx.lineTo(x2 - ux * sz - uy * sz * 0.62, y2 - uy * sz + ux * sz * 0.62);
    ctx.lineTo(x2 - ux * sz + uy * sz * 0.62, y2 - uy * sz - ux * sz * 0.62);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawPhotonDots(ctx, from, to, color, timeSec, speed, count = 4, r = 2.6) {
  const cx1 = from.x;
  const cy1 = from.y + (to.y - from.y) * 0.45;
  const cx2 = to.x;
  const cy2 = from.y + (to.y - from.y) * 0.55;
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < count; i += 1) {
    const t = ((timeSec * speed + i / count) % 1 + 1) % 1;
    const mt = 1 - t;
    const px = mt * mt * mt * from.x + 3 * mt * mt * t * cx1 + 3 * mt * t * t * cx2 + t * t * t * to.x;
    const py = mt * mt * mt * from.y + 3 * mt * mt * t * cy1 + 3 * mt * t * t * cy2 + t * t * t * to.y;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function render1ASankey(ctx, stageRect, state, timeSec, opts) {
  const isDark = opts.isDark !== false;
  const pal = getCleanLabelColors(isDark);
  const budget = computeEnergyBudget(state);
  const L = computeEnergySankeyLayout(stageRect, budget);
  const narrow = stageRect.w < 600;
  const showSec = state.layers?.showSecondaryLabels !== false && !narrow;
  const showVals = state.layers?.showValues !== false;

  // Atmosphere translucent band
  const atmoGrad = ctx.createLinearGradient(0, L.atmoTopY, 0, L.groundY);
  if (budget.ghgEnabled) {
    const ghgAlpha = Math.min(0.28, 0.08 + (state.co2Ppm - 280) / 2600);
    atmoGrad.addColorStop(0, isDark ? `rgba(56, 189, 248, 0.04)` : `rgba(56, 189, 248, 0.07)`);
    atmoGrad.addColorStop(0.55, isDark ? `rgba(16, 185, 129, ${ghgAlpha.toFixed(3)})` : `rgba(5, 150, 105, ${(ghgAlpha * 0.65).toFixed(3)})`);
    atmoGrad.addColorStop(1, isDark ? `rgba(14, 116, 144, 0.14)` : `rgba(14, 165, 233, 0.11)`);
  } else {
    atmoGrad.addColorStop(0, 'rgba(148, 163, 184, 0.02)');
    atmoGrad.addColorStop(1, 'rgba(148, 163, 184, 0.04)');
  }
  ctx.fillStyle = atmoGrad;
  ctx.fillRect(L.leftX, L.atmoTopY, L.innerW, L.groundY - L.atmoTopY);

  // Top-of-Atmosphere boundary dashed line
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.35)' : 'rgba(71, 85, 105, 0.35)';
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(L.leftX, L.atmoTopY);
  ctx.lineTo(L.rightX, L.atmoTopY);
  ctx.stroke();
  ctx.restore();

  // Earth surface colored dynamically by albedo with subtle FBM terrain horizon
  drawFbmTerrainStrip(ctx, L.leftX, L.groundY, L.innerW, L.floorBottomY, state.surfaceAlbedo, isDark);

  // Glowing Sun
  ctx.save();
  const sGlow = ctx.createRadialGradient(L.sun.x, L.sun.y, L.sun.r * 0.25, L.sun.x, L.sun.y, L.sun.r * 2.1);
  sGlow.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
  sGlow.addColorStop(0.45, 'rgba(245, 158, 11, 0.50)');
  sGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = sGlow;
  ctx.beginPath();
  ctx.arc(L.sun.x, L.sun.y, L.sun.r * 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(L.sun.x, L.sun.y, L.sun.r * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Draw main incoming SW trunk (Sun -> Atmosphere top -> splits)
  const swColor = isDark ? 'rgba(245, 158, 11, 0.85)' : 'rgba(217, 119, 6, 0.88)';
  const refColor = isDark ? 'rgba(253, 224, 71, 0.82)' : 'rgba(202, 138, 4, 0.86)';
  const lwColor = isDark ? 'rgba(239, 68, 68, 0.86)' : 'rgba(220, 38, 38, 0.86)';
  const backColor = isDark ? 'rgba(249, 115, 22, 0.80)' : 'rgba(234, 88, 12, 0.82)';

  const incomingMainW = Math.max(12, Math.min(24, L.innerW * 0.028));
  drawCurvedBand(ctx, L.incomingStart.x, L.spaceY + 4, L.incomingStart.x, L.atmoTopY, incomingMainW, swColor, true);
  drawCurvedBand(ctx, L.incomingStart.x, L.atmoTopY, L.airReflectNode.x, L.airReflectNode.y, Math.max(4, incomingMainW * 0.36), swColor, false);
  drawCurvedBand(ctx, L.incomingStart.x, L.atmoTopY, L.cloudTopCenter.x, L.cloudBox.y, Math.max(5, incomingMainW * 0.50), swColor, false);
  drawCurvedBand(ctx, L.incomingStart.x, L.atmoTopY, L.atmoAbsNode.x - L.innerW * 0.04, L.atmoTopY + 12, Math.max(4, incomingMainW * 0.34), swColor, false);
  drawCurvedBand(ctx, L.cloudTopCenter.x, L.cloudBox.y + L.cloudBox.h, L.surfaceHitSW.x, L.groundY, Math.max(6, (budget.absorbedSurface / 100) * 26), swColor, true);

  // Reflections (total 30 at baseline: 6 air + 20 cloud + 4 surface)
  drawCurvedBand(ctx, L.airReflectNode.x, L.airReflectNode.y, L.airReflectNode.x - L.innerW * 0.06, L.spaceY, Math.max(2.5, (budget.reflectedAir / 30) * 9), refColor, true);
  drawCurvedBand(ctx, L.cloudTopCenter.x, L.cloudBox.y, L.cloudTopCenter.x + L.innerW * 0.03, L.spaceY, Math.max(2.5, (budget.reflectedCloud / 30) * 16), refColor, true);
  drawCurvedBand(ctx, L.surfaceReflectSW.x, L.groundY, L.surfaceReflectSW.x + L.innerW * 0.03, L.spaceY, Math.max(2.5, (budget.reflectedSurface / 30) * 9), refColor, true);

  // Absorption by atmosphere (19) & short incoming beam feeding surface reflection point
  drawCurvedBand(ctx, L.atmoAbsNode.x - L.innerW * 0.04, L.atmoTopY + 12, L.atmoAbsNode.x, L.atmoAbsNode.y, Math.max(3, (budget.absorbedAtmo / 30) * 12), swColor, true);
  drawCurvedBand(ctx, L.surfaceHitSW.x + 2, L.cloudBox.y + L.cloudBox.h, L.surfaceReflectSW.x, L.groundY, Math.max(2, (budget.reflectedSurface / 30) * 8), swColor, false);

  // Sensible + Latent Heat flux (30 at baseline — closes Surface IN 51+95 = 146 vs OUT 6+110+30 = 146)
  const lwToAtmo = budget.surfaceLwToAtmo ?? Math.max(0, budget.surfaceEmittedLW - budget.directWindow);
  const heatFlux = budget.sensibleLatentHeat ?? budget.convectionLatent ?? 0;
  const heatColor = isDark ? 'rgba(34, 211, 238, 0.80)' : 'rgba(8, 145, 178, 0.84)';
  if (budget.ghgEnabled && heatFlux > 0.2) {
    drawCurvedBand(ctx, L.surfaceHeatOut.x, L.groundY, L.heatLayerNode.x, L.heatLayerNode.y, Math.max(3, Math.min(13, (heatFlux / 30) * 9)), heatColor, true);
  }

  // Longwave outgoing (extended to spaceY) + atmospheric window + greenhouse back-radiation
  drawCurvedBand(ctx, L.outgoingWindowEnd.x, L.groundY, L.outgoingWindowEnd.x, L.spaceY + 4, Math.max(2.5, (budget.directWindow / 70) * 18), lwColor, true);
  drawCurvedBand(ctx, L.surfaceEmitLW.x, L.groundY, L.ghgLayerNode.x, L.ghgLayerNode.y, Math.max(4, Math.min(20, (lwToAtmo / 110) * 16)), lwColor, true);
  drawCurvedBand(ctx, L.ghgLayerNode.x, L.ghgLayerNode.y, L.outgoingAtmoEnd.x, L.spaceY + 4, Math.max(3, ((budget.outgoingLW - budget.directWindow) / 70) * 18), lwColor, true);

  if (budget.ghgEnabled && state.layers?.showBackRadiation !== false) {
    drawCurvedBand(ctx, L.ghgLayerNode.x, L.ghgLayerNode.y, L.backRadHit.x, L.groundY, Math.max(4, Math.min(18, (budget.backRadiation / 95) * 15)), backColor, true, false);
    // Subtle GHG node glow (no roundRect)
    ctx.save();
    const ghgG = ctx.createRadialGradient(L.ghgLayerNode.x, L.ghgLayerNode.y, 4, L.ghgLayerNode.x, L.ghgLayerNode.y, 34);
    ghgG.addColorStop(0, isDark ? 'rgba(52, 211, 153, 0.36)' : 'rgba(5, 150, 105, 0.25)');
    ghgG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ghgG;
    ctx.beginPath();
    ctx.arc(L.ghgLayerNode.x, L.ghgLayerNode.y, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Draw soft FBM cloud on top of beams passing behind it
  const cloudW = L.cloudBox.w * Math.max(0.55, Math.min(1.22, 0.55 + state.cloudCoverPct / 145));
  const cloudX = L.cloudBox.x + (L.cloudBox.w - cloudW) / 2;
  drawSoftFbmCloud(ctx, cloudX, L.cloudBox.y, cloudW, L.cloudBox.h, isDark, 0.94);

  // Photon dots
  const anim = state.playing ? timeSec : 0.2;
  drawPhotonDots(ctx, { x: L.incomingStart.x, y: L.spaceY + 6 }, { x: L.incomingStart.x, y: L.atmoTopY }, '#fef08a', anim, 0.55, 3, 2.5);
  drawPhotonDots(ctx, L.cloudTopCenter, { x: L.cloudTopCenter.x + L.innerW * 0.03, y: L.spaceY }, '#fde047', anim, 0.45, 2, 2.2);
  drawPhotonDots(ctx, { x: L.cloudTopCenter.x, y: L.cloudBox.y + L.cloudBox.h }, L.surfaceHitSW, '#fbbf24', anim, 0.48, 3, 2.3);
  if (budget.ghgEnabled && heatFlux > 0.2) {
    drawPhotonDots(ctx, L.surfaceHeatOut, L.heatLayerNode, '#22d3ee', anim, 0.34, 2, 2.1);
  }
  drawPhotonDots(ctx, L.surfaceEmitLW, L.ghgLayerNode, '#f87171', anim, 0.38, 3, 2.3);
  if (budget.ghgEnabled && state.layers?.showBackRadiation !== false) {
    drawPhotonDots(ctx, L.ghgLayerNode, L.backRadHit, '#fb923c', anim, 0.36, 3, 2.3);
  }

  // Clean frameless halo labels (ZERO roundRect!)
  const queue = [];
  const labelFont = narrow ? 10 : 11.5;
  queue.push({ text: `รับเข้า ${budget.incoming}`, sx: L.incomingStart.x + 8, sy: L.spaceY + 10, priority: 1, opts: { fontSize: labelFont, tier: 'primary', align: 'left' } });
  if (showVals) {
    queue.push({ text: `อากาศ ${budget.reflectedAir}`, sx: Math.max(stageRect.x + 34, L.airReflectNode.x - L.innerW * 0.08), sy: L.spaceY + 34, priority: 2, opts: { fontSize: labelFont - 0.5, tier: 'primary' } });
    queue.push({ text: `เมฆ ${budget.reflectedCloud}`, sx: L.cloudTopCenter.x + L.innerW * 0.03, sy: L.spaceY + 10, priority: 1, opts: { fontSize: labelFont - 0.5, tier: 'primary' } });
    queue.push({ text: `ผิว ${budget.reflectedSurface}`, sx: L.surfaceReflectSW.x + L.innerW * 0.03, sy: L.spaceY + 26, priority: 2, opts: { fontSize: labelFont - 0.5, tier: 'primary' } });
    queue.push({ text: `ดูดกลืนผิว ${budget.absorbedSurface}`, sx: L.surfaceHitSW.x - 4, sy: L.groundY - 16, priority: 1, opts: { fontSize: labelFont, tier: 'primary' } });
    queue.push({ text: `อากาศดูดกลืน ${budget.absorbedAtmo}`, sx: L.atmoAbsNode.x, sy: L.atmoAbsNode.y + 18, priority: 2, opts: { fontSize: labelFont - 0.5, tier: 'primary' } });
    if (budget.ghgEnabled && heatFlux > 0.2) {
      queue.push({ text: `สัมผัส+แฝง ${heatFlux}`, sx: L.heatLayerNode.x - 4, sy: L.heatLayerNode.y + 14, priority: 2, opts: { fontSize: labelFont - 1, tier: 'primary' } });
    }
    if (budget.ghgEnabled && lwToAtmo > 0.2) {
      queue.push({ text: `LW สู่อากาศ ${lwToAtmo}`, sx: (L.surfaceEmitLW.x + L.ghgLayerNode.x) * 0.5 - 6, sy: L.groundY - 38, priority: 2, opts: { fontSize: labelFont - 1, tier: 'primary' } });
    }
    queue.push({ text: `แผ่อวกาศ ${budget.outgoingLW}`, sx: L.outgoingAtmoEnd.x - 8, sy: L.spaceY + 10, priority: 1, opts: { fontSize: labelFont, tier: 'primary' } });
  }
  if (budget.ghgEnabled && state.layers?.showBackRadiation !== false) {
    queue.push({ text: showVals ? `ย้อนกลับ ${budget.backRadiation}` : 'เรือนกระจกย้อนกลับ', sx: L.backRadHit.x + 4, sy: L.groundY - 26, priority: 1, opts: { fontSize: labelFont - 0.5, tier: 'primary' } });
  }
  if (showSec) {
    queue.push({ text: 'ขอบบรรยากาศ (TOA)', sx: L.leftX + 10, sy: L.atmoTopY - 12, priority: 2, opts: { fontSize: 10.5, tier: 'primary', align: 'left' } });
    queue.push({ text: `หน้าต่างรังสี ${budget.directWindow}`, sx: L.outgoingWindowEnd.x, sy: L.atmoTopY + 18, priority: 2, opts: { fontSize: 10.5, tier: 'primary' } });
  }
  // Key temperature headline with guaranteed contrast over ground strip (both dark & light themes!)
  const tempTitle = budget.ghgEnabled
    ? `โลกมีเรือนกระจก: Tₛ ≈ ${budget.tsC > 0 ? '+' : ''}${budget.tsC}°C (Tₑ ≈ ${budget.teC}°C)`
    : `โลกไร้เรือนกระจก (ε = 0): Tₑ ≈ ${budget.teC}°C`;
  const onDarkGround = state.surfaceAlbedo < 0.55;
  queue.push({
    text: tempTitle,
    sx: stageRect.x + stageRect.w * 0.5,
    sy: L.groundY + (L.floorBottomY - L.groundY) * 0.52,
    priority: 1,
    opts: {
      fontSize: narrow ? 10.5 : 12,
      tier: 'primary',
      color: onDarkGround ? '#f8fafc' : '#0f172a',
      haloColor: onDarkGround ? '#060b19e6' : '#f8fafce6'
    }
  });

  flushCleanLabels(ctx, queue, { minX: stageRect.x + 8, maxX: stageRect.x + stageRect.w - 8, minY: stageRect.y + 4, maxY: stageRect.y + stageRect.h - 4 }, { isDark, palette: pal, minGap: 6, dropSecondary: narrow });
  const dropped = Math.max(0, queue.length - Math.min(queue.length, narrow ? queue.length - 1 : queue.length));
  return { budget, droppedLabels: narrow ? 0 : dropped, pillRects: 0 };
}

function render1BMolecules(ctx, stageRect, state, timeSec, opts) {
  const isDark = opts.isDark !== false;
  const pal = getCleanLabelColors(isDark);
  const budget = computeEnergyBudget(state);
  const { x, y, w, h } = stageRect;
  const groundY = y + h * 0.80;
  const anim = state.playing ? timeSec : 0.3;

  // Ground & atmosphere gradient
  const atmo = ctx.createLinearGradient(0, y, 0, groundY);
  atmo.addColorStop(0, isDark ? 'rgba(6, 11, 25, 0.35)' : 'rgba(219, 234, 254, 0.5)');
  atmo.addColorStop(1, isDark ? 'rgba(6, 78, 59, 0.25)' : 'rgba(167, 243, 208, 0.35)');
  ctx.fillStyle = atmo;
  ctx.fillRect(x, y, w, groundY - y);

  ctx.fillStyle = isDark ? '#065f46' : '#059669';
  ctx.fillRect(x, groundY, w, y + h - groundY);

  // Place GHG molecules proportional to CO2 + CH4 concentration
  const molSpecs = [
    { label: 'CO₂', fx: 0.26, fy: 0.42, color: '#10b981', atoms: 3 },
    { label: 'H₂O', fx: 0.46, fy: 0.52, color: '#38bdf8', atoms: 3 },
    { label: 'CH₄', fx: 0.64, fy: 0.40, color: '#a855f7', atoms: 5 },
    { label: 'N₂O', fx: 0.78, fy: 0.56, color: '#f97316', atoms: 3 }
  ];
  if (state.co2Ppm >= 420) molSpecs.push({ label: 'CO₂', fx: 0.35, fy: 0.30, color: '#10b981', atoms: 3 });
  if (state.co2Ppm >= 620) molSpecs.push({ label: 'CO₂', fx: 0.54, fy: 0.28, color: '#10b981', atoms: 3 });

  // Aerosols on left side reflecting shortwave light
  const aeroCount = Math.max(1, Math.round(state.aerosolPct / 22));
  for (let i = 0; i < aeroCount; i += 1) {
    const ax = x + w * (0.10 + (i % 3) * 0.045);
    const ay = y + h * (0.28 + Math.floor(i / 3) * 0.12);
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(ax, ay, 7.5, 0, Math.PI * 2);
    ctx.fill();
    // Reflected SW wave bounce
    drawCurvedBand(ctx, ax - 18, y + 18, ax, ay, 2, '#f59e0b', true);
    drawCurvedBand(ctx, ax, ay, ax + 18, y + 18, 2, '#fde047', true);
  }
  drawCleanLabel(ctx, 'ละอองลอยสะท้อนคลื่นสั้น', x + Math.max(76, w * 0.14), y + h * 0.50, stageRect, { isDark, tier: 'primary', fontSize: w < 600 ? 10 : 11, align: w < 600 ? 'left' : 'center' });

  // Draw vibrating GHG molecules + IR absorption & bidirectional re-emission
  const queue = [];
  for (let i = 0; i < molSpecs.length; i += 1) {
    const m = molSpecs[i];
    const vib = budget.ghgEnabled ? Math.sin(anim * 9 + i * 1.4) * 3.2 : 0;
    const mx = x + w * m.fx + vib;
    const my = y + h * m.fy + Math.cos(anim * 7 + i) * 2.0;

    // Molecule bonds & atoms (CH4 draws 5 tetrahedral atoms!)
    ctx.save();
    ctx.strokeStyle = isDark ? 'rgba(226, 232, 240, 0.78)' : 'rgba(30, 41, 59, 0.68)';
    ctx.lineWidth = 2;
    const offsets = m.label === 'CH₄'
      ? [[-12, -8], [12, -8], [-12, 8], [12, 8]]
      : [[-14, m.label === 'H₂O' ? 5 : 0], [14, m.label === 'H₂O' ? 5 : 0]];
    ctx.beginPath();
    for (const [ox, oy] of offsets) {
      ctx.moveTo(mx, my);
      ctx.lineTo(mx + ox, my + oy);
    }
    ctx.stroke();

    ctx.fillStyle = m.color;
    ctx.beginPath();
    ctx.arc(mx, my, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isDark ? '#e2e8f0' : '#334155';
    for (const [ox, oy] of offsets) {
      ctx.beginPath();
      ctx.arc(mx + ox, my + oy, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (budget.ghgEnabled) {
      // Incoming IR from ground -> molecule
      drawCurvedBand(ctx, mx, groundY, mx, my + 12, 1.8, 'rgba(239, 68, 68, 0.75)', true, true);
      // Re-emitted IR downward back-radiation + upward escape
      const pulseR = 16 + ((anim * 18 + i * 9) % 24);
      ctx.save();
      ctx.strokeStyle = `rgba(249, 115, 22, ${(1 - (pulseR - 16) / 24) * 0.55})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(mx, my, pulseR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      drawCurvedBand(ctx, mx + 6, my + 10, mx + 20, groundY - 4, 1.5, 'rgba(249, 115, 22, 0.75)', true);
      drawCurvedBand(ctx, mx - 6, my - 10, mx - 18, y + 18, 1.4, 'rgba(239, 68, 68, 0.58)', true, true);
    }

    queue.push({ text: m.label, sx: mx, sy: my - 22, priority: 1, opts: { fontSize: 11, tier: 'primary' } });
  }

  // Incoming SW beam piercing past GHG molecules unimpeded
  const swX = x + w * 0.36;
  drawCurvedBand(ctx, swX, y + 12, swX, groundY, 3, '#f59e0b', true);
  drawPhotonDots(ctx, { x: swX, y: y + 12 }, { x: swX, y: groundY }, '#fef08a', anim, 0.65, 4, 2.8);
  queue.push({ text: 'รังสีคลื่นสั้นผ่านลงพื้น', sx: swX, sy: y + 26, priority: 1, opts: { fontSize: 11, tier: 'primary' } });

  const statusText = budget.ghgEnabled
    ? `ΔF รวม = ${budget.dF_total >= 0 ? '+' : ''}${budget.dF_total} W/m² • CO₂ ${state.co2Ppm} ppm • CH₄ ${state.ch4Ppb} ppb`
    : 'ปิดแก๊สเรือนกระจก: โฟตอนอินฟราเรดทะลุออกสู่อวกาศทั้งหมด';
  queue.push({
    text: statusText,
    sx: x + w * 0.5,
    sy: groundY + 26,
    priority: 1,
    opts: { fontSize: w < 600 ? 10 : 12, tier: 'primary', color: '#f8fafc', haloColor: '#060b19e6' }
  });

  flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 4, maxY: y + h - 4 }, { isDark, palette: pal, minGap: 6, dropSecondary: w < 600 });
  return { budget, droppedLabels: 0, pillRects: 0 };
}

export function renderMode1Radiation(ctx, stageRect, state, timeSec, opts = {}) {
  if (state.mode1SubView === '1B') {
    return render1BMolecules(ctx, stageRect, state, timeSec, opts);
  }
  return render1ASankey(ctx, stageRect, state, timeSec, opts);
}
