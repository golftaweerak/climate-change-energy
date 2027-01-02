/**
 * Mode 4 Renderer — 4A: SSP Scenarios, Carbon Balance & Ocean Acidification/Coral Bleaching
 *                   4B: Archimedes Sea-Ice vs Land-Ice Tanks & Gulf of Thailand Shoreline
 * Strictly ZERO ctx.roundRect calls on the stage canvas (Zero Pill-Badge Rule).
 */

import { computeScenarioAtYear, computeSeaLevelRise } from '../core/physics-scenarios-slr.js?v=51';
import { getCleanLabelColors, flushCleanLabels, drawCleanLabel, drawOrganicFoliageCluster, getSoftCloudStamp } from './backdrop.js?v=51';
import { renderGulfSlrDiorama3D } from '../../share/realworld/climate-diorama-engine.js?v=13';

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

function drawLayeredForestBank(ctx, x0, x1, groundY, count, isDark) {
  const span = Math.max(40, x1 - x0);
  // Subtle undulating grassy knoll silhouette behind canopies (Bezier, zero triangles)
  ctx.save();
  ctx.fillStyle = isDark ? '#0f3d28' : '#059669';
  ctx.beginPath();
  ctx.moveTo(x0, groundY + 2);
  ctx.bezierCurveTo(
    x0 + span * 0.25, groundY - 12,
    x0 + span * 0.55, groundY - 6,
    x1, groundY + 2
  );
  ctx.closePath();
  ctx.fill();

  const slots = Math.max(1, Math.min(6, count));
  const step = Math.min(28, span / Math.max(2.5, slots * 0.92));
  for (let i = 0; i < slots; i += 1) {
    const cx = x0 + 22 + i * step;
    const h = 30 + ((i * 7) % 3) * 7;
    // Slightly curved organic trunk anchored flush on groundY
    ctx.strokeStyle = isDark ? '#4d3629' : '#6b4226';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, groundY + 1);
    ctx.bezierCurveTo(cx - 2, groundY - h * 0.25, cx + 2, groundY - h * 0.36, cx, groundY - h * 0.48);
    ctx.stroke();

    // Overlapping organic canopy puffs: shaded base -> mid -> sunlit crown
    ctx.fillStyle = isDark ? '#064e3b' : '#047857';
    ctx.beginPath();
    ctx.ellipse(cx - h * 0.16, groundY - h * 0.48, h * 0.28, h * 0.21, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + h * 0.18, groundY - h * 0.46, h * 0.26, h * 0.20, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isDark ? '#15803d' : '#10b981';
    ctx.beginPath();
    ctx.ellipse(cx - h * 0.08, groundY - h * 0.62, h * 0.30, h * 0.24, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + h * 0.14, groundY - h * 0.58, h * 0.24, h * 0.19, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isDark ? '#22c55e' : '#34d399';
    ctx.beginPath();
    ctx.ellipse(cx - h * 0.02, groundY - h * 0.72, h * 0.20, h * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCausticRays(ctx, oceanX, seaTopY, oceanW, seaH, anim, acidTint) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(oceanX, seaTopY);
  ctx.lineTo(oceanX + oceanW, seaTopY);
  ctx.lineTo(oceanX + oceanW, seaTopY + seaH);
  ctx.lineTo(oceanX, seaTopY + seaH);
  ctx.closePath();
  ctx.clip();
  const rayCount = 6;
  const alphaBase = 0.13 - acidTint * 0.04;
  for (let i = 0; i < rayCount; i += 1) {
    const f = (i + 0.5) / rayCount;
    const sway = Math.sin(anim * 0.85 + i * 1.35) * 9;
    const topX = oceanX + f * oceanW + sway;
    const topW = 14 + (i % 2) * 10;
    const botX = topX + 26 + Math.cos(anim * 0.65 + i) * 7;
    const botW = topW * 2.2;
    const rg = ctx.createLinearGradient(topX, seaTopY, botX, seaTopY + seaH * 0.88);
    rg.addColorStop(0, `rgba(186, 230, 253, ${alphaBase.toFixed(3)})`);
    rg.addColorStop(0.55, `rgba(125, 211, 252, ${(alphaBase * 0.42).toFixed(3)})`);
    rg.addColorStop(1, 'rgba(125, 211, 252, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(topX - topW * 0.5, seaTopY);
    ctx.lineTo(topX + topW * 0.5, seaTopY);
    ctx.lineTo(botX + botW * 0.5, seaTopY + seaH * 0.90);
    ctx.lineTo(botX - botW * 0.5, seaTopY + seaH * 0.90);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawStaghornCoral(ctx, bx, by, scale, baseCol, tipCol) {
  ctx.save();
  ctx.lineCap = 'round';
  const limbs = [
    [-0.12, -0.35, -0.44, -0.68, -0.58, -1.02, 5.2],
    [-0.28, -0.55, -0.26, -0.82, -0.36, -1.16, 4.0],
    [-0.02, -0.46, -0.06, -0.82, -0.10, -1.24, 5.4],
    [ 0.04, -0.54,  0.16, -0.78,  0.22, -1.14, 4.4],
    [ 0.14, -0.38,  0.40, -0.62,  0.54, -0.96, 4.8],
    [ 0.30, -0.52,  0.48, -0.60,  0.66, -0.76, 3.6]
  ];
  // Thick organic base mound seated flush on reef
  ctx.fillStyle = baseCol;
  ctx.beginPath();
  ctx.ellipse(bx, by - 3 * scale, 10 * scale, 5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tapered curved antler branches
  for (const [cx1, cy1, cx2, cy2, ex, ey, lw] of limbs) {
    ctx.strokeStyle = baseCol;
    ctx.lineWidth = lw * scale;
    ctx.beginPath();
    ctx.moveTo(bx + cx1 * 18 * scale, by - 2);
    ctx.bezierCurveTo(
      bx + cx1 * 38 * scale, by + cy1 * 38 * scale,
      bx + cx2 * 38 * scale, by + cy2 * 38 * scale,
      bx + ex * 38 * scale, by + ey * 38 * scale
    );
    ctx.stroke();
    // Rounded pale growing tip
    ctx.fillStyle = tipCol;
    ctx.beginPath();
    ctx.arc(bx + ex * 38 * scale, by + ey * 38 * scale, Math.max(1.8, lw * 0.48 * scale), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBrainCoral(ctx, bx, by, rx, ry, baseCol, ridgeCol) {
  ctx.save();
  const rg = ctx.createRadialGradient(bx - rx * 0.25, by - ry * 0.9, rx * 0.15, bx, by - ry * 0.4, rx * 1.15);
  rg.addColorStop(0, ridgeCol);
  rg.addColorStop(0.65, baseCol);
  rg.addColorStop(1, 'rgba(15, 23, 42, 0.32)');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(bx - rx, by + 1);
  ctx.bezierCurveTo(bx - rx * 1.05, by - ry * 1.08, bx + rx * 1.05, by - ry * 1.08, bx + rx, by + 1);
  ctx.closePath();
  ctx.fill();

  // Meandering brain-coral ridges
  ctx.strokeStyle = ridgeCol;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  const rows = 4;
  for (let i = 0; i < rows; i += 1) {
    const f = (i + 0.7) / (rows + 0.4);
    const y0 = by - ry * 0.88 * (1 - f * 0.72);
    const hw = rx * Math.sin(Math.acos(Math.max(-0.98, Math.min(0.98, 1 - f * 1.12)))) * 0.78;
    ctx.beginPath();
    ctx.moveTo(bx - hw, y0);
    ctx.bezierCurveTo(bx - hw * 0.35, y0 - 4.5, bx + hw * 0.15, y0 + 4.5, bx + hw * 0.55, y0 - 2.5);
    ctx.bezierCurveTo(bx + hw * 0.78, y0 - 4, bx + hw * 0.92, y0 + 1, bx + hw, y0);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTableCoral(ctx, bx, by, w, h, baseCol, rimCol) {
  ctx.save();
  // Pedestal stalk anchored flush
  ctx.fillStyle = baseCol;
  ctx.beginPath();
  ctx.moveTo(bx - w * 0.14, by + 2);
  ctx.bezierCurveTo(bx - w * 0.10, by - h * 0.45, bx - w * 0.22, by - h * 0.72, bx - w * 0.36, by - h * 0.82);
  ctx.lineTo(bx + w * 0.36, by - h * 0.82);
  ctx.bezierCurveTo(bx + w * 0.20, by - h * 0.70, bx + w * 0.10, by - h * 0.45, bx + w * 0.14, by + 2);
  ctx.closePath();
  ctx.fill();

  // Scalloped shaded underside plate
  ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
  ctx.beginPath();
  ctx.ellipse(bx, by - h * 0.80, w * 0.52, h * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bright tiered wavy coral plate
  ctx.fillStyle = baseCol;
  ctx.beginPath();
  ctx.moveTo(bx - w * 0.54, by - h * 0.86);
  ctx.bezierCurveTo(bx - w * 0.35, by - h * 1.12, bx - w * 0.08, by - h * 1.00, bx, by - h * 1.08);
  ctx.bezierCurveTo(bx + w * 0.18, by - h * 1.14, bx + w * 0.40, by - h * 1.06, bx + w * 0.54, by - h * 0.86);
  ctx.bezierCurveTo(bx + w * 0.32, by - h * 0.70, bx - w * 0.32, by - h * 0.70, bx - w * 0.54, by - h * 0.86);
  ctx.closePath();
  ctx.fill();

  // Highlighted coral rim polyps
  ctx.strokeStyle = rimCol;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(bx - w * 0.48, by - h * 0.89);
  ctx.bezierCurveTo(bx - w * 0.22, by - h * 1.08, bx + w * 0.20, by - h * 1.09, bx + w * 0.48, by - h * 0.89);
  ctx.stroke();
  ctx.restore();
}

function drawSeaFanCoral(ctx, bx, by, h, col, anim) {
  ctx.save();
  const sway = Math.sin(anim * 1.25) * 3.5;
  ctx.strokeStyle = col;
  ctx.lineCap = 'round';
  const fronds = [-0.62, -0.34, -0.10, 0.14, 0.40, 0.66];
  for (let i = 0; i < fronds.length; i += 1) {
    const k = fronds[i];
    const ex = bx + k * h * 0.76 + sway * (0.4 + Math.abs(k));
    const ey = by - h * (0.72 + (1 - Math.abs(k)) * 0.30);
    ctx.lineWidth = i === 2 || i === 3 ? 2.4 : 1.7;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.bezierCurveTo(bx + k * h * 0.18, by - h * 0.35, ex - k * 8, ey + h * 0.22, ex, ey);
    ctx.stroke();
  }
  // Fine fan web cross-veins
  ctx.lineWidth = 0.9;
  for (let r = 0.36; r <= 0.78; r += 0.21) {
    ctx.beginPath();
    ctx.moveTo(bx - h * 0.40 * r + sway * r * 0.4, by - h * r);
    ctx.bezierCurveTo(
      bx - h * 0.10 * r + sway * r * 0.6, by - h * (r + 0.08),
      bx + h * 0.16 * r + sway * r * 0.6, by - h * (r + 0.04),
      bx + h * 0.44 * r + sway * r * 0.4, by - h * (r - 0.02)
    );
    ctx.stroke();
  }
  ctx.restore();
}

function drawGlassBeaker(ctx, tx, topY, botY, tw, isDark) {
  ctx.save();
  // Subtle left & right glass specular reflection strips
  const gLeft = ctx.createLinearGradient(tx, 0, tx + 18, 0);
  gLeft.addColorStop(0, isDark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.52)');
  gLeft.addColorStop(0.55, isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.18)');
  gLeft.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gLeft;
  ctx.fillRect(tx + 3, topY + 3, 16, botY - topY - 6);

  const gRight = ctx.createLinearGradient(tx + tw - 12, 0, tx + tw, 0);
  gRight.addColorStop(0, 'rgba(255,255,255,0)');
  gRight.addColorStop(1, isDark ? 'rgba(186,230,253,0.14)' : 'rgba(255,255,255,0.42)');
  ctx.fillStyle = gRight;
  ctx.fillRect(tx + tw - 12, topY + 3, 9, botY - topY - 6);

  // Subtle graduation ticks on right wall
  ctx.strokeStyle = isDark ? 'rgba(226,232,240,0.28)' : 'rgba(30,41,59,0.24)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 4; i += 1) {
    const ty = botY - ((botY - topY) * i) / 5;
    const len = i % 2 === 0 ? 11 : 6;
    ctx.beginPath();
    ctx.moveTo(tx + tw - len - 2, ty);
    ctx.lineTo(tx + tw - 2, ty);
    ctx.stroke();
  }

  // Flared glass rim lip & crisp wall stroke
  ctx.strokeStyle = isDark ? 'rgba(224,242,254,0.68)' : 'rgba(15,23,42,0.58)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(tx - 4, topY);
  ctx.lineTo(tx, topY + 4);
  ctx.lineTo(tx, botY);
  ctx.lineTo(tx + tw, botY);
  ctx.lineTo(tx + tw, topY + 4);
  ctx.lineTo(tx + tw + 4, topY);
  ctx.stroke();
  ctx.restore();
}

function drawFacetedSeaIce(ctx, cx, waterY, iceW, iceH) {
  const hw = iceW * 0.5;
  const topH = iceH * 0.16;
  const subH = iceH * 0.86;
  ctx.save();
  // Submerged crystalline refracted body (below waterY)
  ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
  ctx.beginPath();
  ctx.moveTo(cx - hw * 0.94, waterY);
  ctx.lineTo(cx - hw * 0.82, waterY + subH * 0.42);
  ctx.lineTo(cx - hw * 0.46, waterY + subH * 0.96);
  ctx.lineTo(cx + hw * 0.08, waterY + subH);
  ctx.lineTo(cx + hw * 0.62, waterY + subH * 0.84);
  ctx.lineTo(cx + hw * 0.92, waterY + subH * 0.34);
  ctx.lineTo(cx + hw * 0.96, waterY);
  ctx.closePath();
  ctx.fill();

  // Subtle shaded right submerged facet
  ctx.fillStyle = 'rgba(56, 189, 248, 0.46)';
  ctx.beginPath();
  ctx.moveTo(cx + hw * 0.04, waterY);
  ctx.lineTo(cx + hw * 0.08, waterY + subH);
  ctx.lineTo(cx + hw * 0.62, waterY + subH * 0.84);
  ctx.lineTo(cx + hw * 0.92, waterY + subH * 0.34);
  ctx.lineTo(cx + hw * 0.96, waterY);
  ctx.closePath();
  ctx.fill();

  // Above-water sunlit white peak facets (~10.5-15% protrusion)
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(cx - hw * 0.94, waterY);
  ctx.lineTo(cx - hw * 0.56, waterY - topH * 0.85);
  ctx.lineTo(cx - hw * 0.06, waterY - topH * 1.15);
  ctx.lineTo(cx + hw * 0.14, waterY - topH * 0.72);
  ctx.lineTo(cx + hw * 0.96, waterY);
  ctx.closePath();
  ctx.fill();

  // Cool cyan shaded right emergent slope
  ctx.fillStyle = '#bae6fd';
  ctx.beginPath();
  ctx.moveTo(cx - hw * 0.06, waterY - topH * 1.15);
  ctx.lineTo(cx + hw * 0.14, waterY - topH * 0.72);
  ctx.lineTo(cx + hw * 0.96, waterY);
  ctx.lineTo(cx + hw * 0.06, waterY);
  ctx.closePath();
  ctx.fill();

  // Internal crystalline facet ridges
  ctx.strokeStyle = 'rgba(255,255,255,0.72)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(cx - hw * 0.06, waterY - topH * 1.15);
  ctx.lineTo(cx + hw * 0.04, waterY);
  ctx.lineTo(cx + hw * 0.08, waterY + subH);
  ctx.moveTo(cx - hw * 0.56, waterY - topH * 0.85);
  ctx.lineTo(cx - hw * 0.36, waterY);
  ctx.lineTo(cx - hw * 0.46, waterY + subH * 0.96);
  ctx.stroke();
  ctx.restore();
}

function drawFacetedLandGlacier(ctx, x0, shelfY, lw, lh) {
  ctx.save();
  // Main sunlit white-blue glacial mass flush on rock shelf
  ctx.fillStyle = '#f1f5f9';
  ctx.beginPath();
  ctx.moveTo(x0, shelfY);
  ctx.lineTo(x0 + lw * 0.04, shelfY - lh * 0.92);
  ctx.lineTo(x0 + lw * 0.36, shelfY - lh * 1.06);
  ctx.lineTo(x0 + lw * 0.68, shelfY - lh * 0.84);
  ctx.lineTo(x0 + lw * 0.94, shelfY - lh * 0.50);
  ctx.lineTo(x0 + lw, shelfY);
  ctx.closePath();
  ctx.fill();

  // Cool pale-blue shadow facet on melting right cliff face
  ctx.fillStyle = '#bae6fd';
  ctx.beginPath();
  ctx.moveTo(x0 + lw * 0.36, shelfY - lh * 1.06);
  ctx.lineTo(x0 + lw * 0.68, shelfY - lh * 0.84);
  ctx.lineTo(x0 + lw * 0.94, shelfY - lh * 0.50);
  ctx.lineTo(x0 + lw, shelfY);
  ctx.lineTo(x0 + lw * 0.54, shelfY);
  ctx.closePath();
  ctx.fill();

  // Crisp facet ridge line
  ctx.strokeStyle = 'rgba(255,255,255,0.82)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(x0 + lw * 0.36, shelfY - lh * 1.06);
  ctx.lineTo(x0 + lw * 0.54, shelfY);
  ctx.moveTo(x0 + lw * 0.68, shelfY - lh * 0.84);
  ctx.lineTo(x0 + lw * 0.78, shelfY);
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

  // Industrial stack position (computed before forest bank so trees clear chimney)
  const stackX = midX - 54;

  // Forest sink trees (number scales with forestSinkPct) — natural layered canopies, zero triangles
  const treeCount = sc.scenarioId === 'custom'
    ? Math.max(1, Math.round((sc.forestSinkPct / 100) * 6))
    : (sc.scenarioId === 'ssp119' ? 6 : (sc.scenarioId === 'ssp245' ? 4 : 2));
  drawLayeredForestBank(ctx, x + 52, stackX - 24, groundY, treeCount, isDark);

  // Industrial stack emitting soft FBM CO2 plume (tapered brick/steel chimney flush on groundY)
  ctx.fillStyle = isDark ? '#475569' : '#64748b';
  ctx.beginPath();
  ctx.moveTo(stackX - 13, groundY);
  ctx.lineTo(stackX - 8, groundY - 48);
  ctx.lineTo(stackX + 8, groundY - 48);
  ctx.lineTo(stackX + 13, groundY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = isDark ? '#64748b' : '#475569';
  ctx.fillRect(stackX - 10, groundY - 51, 20, 4);
  const plumeStrength = Math.max(0.1, Math.min(1, (sc.co2Ppm - 280) / 800));
  const pStamp = getSoftCloudStamp();
  for (let i = 0; i < 6; i += 1) {
    const t = ((anim * 0.35 + i / 6) % 1);
    const px = stackX + t * 28 + Math.sin(t * 5 + anim) * 4;
    const py = groundY - 52 - t * (groundY - y - 100);
    if (pStamp && typeof ctx.drawImage === 'function') {
      const sz = 22 + t * 34;
      ctx.save();
      ctx.globalAlpha = (1 - t) * plumeStrength * 0.68;
      ctx.drawImage(pStamp, px - sz * 0.5, py - sz * 0.5, sz, sz);
      ctx.restore();
    } else {
      ctx.fillStyle = `rgba(148, 163, 184, ${((1 - t) * plumeStrength * 0.72).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(px, py, 8 + t * 14, 0, Math.PI * 2);
      ctx.fill();
    }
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

  // Subtle caustic sunbeam rays descending into water
  drawCausticRays(ctx, oceanX, seaTopY, oceanW, seaBotY - seaTopY, anim, acidTint);

  // Gently contoured sandy reef seabed
  ctx.fillStyle = isDark ? '#6b655d' : '#d6d3d1';
  ctx.beginPath();
  ctx.moveTo(oceanX, seaBotY);
  ctx.lineTo(oceanX, seaBotY - 19);
  ctx.bezierCurveTo(
    oceanX + oceanW * 0.28, seaBotY - 28,
    oceanX + oceanW * 0.62, seaBotY - 14,
    oceanX + oceanW, seaBotY - 21
  );
  ctx.lineTo(oceanX + oceanW, seaBotY);
  ctx.closePath();
  ctx.fill();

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

  // Diverse organic coral reef smoothly paling to chalk-white skeleton on bleaching
  const bleachT = Math.max(0, Math.min(1, sc.coralBleachingRiskPct / 100));
  const coralScale = Math.max(0.68, Math.min(1.08, oceanW / 320));
  const reefY = seaBotY - 17;
  drawStaghornCoral(
    ctx,
    oceanX + oceanW * 0.19, reefY - 3, 1.05 * coralScale,
    lerpHex('#f43f5e', '#e2e8f0', bleachT),
    lerpHex('#fda4af', '#f8fafc', bleachT)
  );
  drawBrainCoral(
    ctx,
    oceanX + oceanW * 0.42, reefY - 2, 25 * coralScale, 20 * coralScale,
    lerpHex('#d97706', '#cbd5e1', bleachT),
    lerpHex('#fde68a', '#f8fafc', bleachT)
  );
  drawTableCoral(
    ctx,
    oceanX + oceanW * 0.65, reefY, 54 * coralScale, 32 * coralScale,
    lerpHex('#a855f7', '#e2e8f0', bleachT),
    lerpHex('#e9d5ff', '#f8fafc', bleachT)
  );
  drawSeaFanCoral(
    ctx,
    oceanX + oceanW * 0.85, reefY - 2, 36 * coralScale,
    lerpHex('#10b981', '#e2e8f0', bleachT),
    anim
  );

  // Pteropod / shell thickness indicator (right corner of seafloor, clamped clear of canvas edge)
  const shellR = 13;
  const shellX = Math.min(oceanX + oceanW - 48, x + w - 54);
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

  // Left tank: Floating SEA ICE (melts smoothly down to 0 ice at ~100%, water locked squarely on refWaterY -> +0.0 mm)
  const lWaterGrad = ctx.createLinearGradient(0, refWaterY, 0, tankBot);
  lWaterGrad.addColorStop(0, isDark ? '#0ea5e9' : '#38bdf8');
  lWaterGrad.addColorStop(0.55, isDark ? '#0284c7' : '#0ea5e9');
  lWaterGrad.addColorStop(1, isDark ? '#082f49' : '#0369a1');
  ctx.fillStyle = lWaterGrad;
  ctx.fillRect(leftTankX + 1, refWaterY, tankW - 2, tankBot - refWaterY - 1);
  if (slr.seaIceMeltPct < 99) {
    const seaIceScale = Math.max(0.08, 1 - slr.seaIceMeltPct / 100);
    const iceW = tankW * 0.48 * seaIceScale;
    const iceH = tankH * 0.36 * seaIceScale;
    drawFacetedSeaIce(ctx, leftTankX + tankW * 0.5, refWaterY, iceW, iceH);
  }
  // Meniscus highlight sheen on water surface
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(leftTankX + 2, refWaterY);
  ctx.lineTo(leftTankX + tankW - 2, refWaterY);
  ctx.stroke();
  drawGlassBeaker(ctx, leftTankX, tankTop, tankBot, tankW, isDark);

  // Right tank: LAND ICE on sloped geological rock shelf + Thermal expansion -> water rises above refWaterY
  const risePx = Math.min(tankH * 0.28, (slr.totalSlrMm / 1200) * (tankH * 0.28));
  const curWaterY = refWaterY - risePx;
  const shelfW = tankW * 0.36;
  const shelfY = tankTop + tankH * 0.26;
  const thermalTint = Math.max(0, Math.min(1, sc.deltaTC / 4.5));
  const rWaterGrad = ctx.createLinearGradient(0, curWaterY, 0, tankBot);
  rWaterGrad.addColorStop(0, lerpHex('#0ea5e9', '#14b8a6', thermalTint * 0.55));
  rWaterGrad.addColorStop(0.55, lerpHex('#0284c7', '#0f766e', thermalTint * 0.55));
  rWaterGrad.addColorStop(1, lerpHex('#082f49', '#115e59', thermalTint * 0.55));
  ctx.fillStyle = rWaterGrad;
  ctx.fillRect(rightTankX + 1, curWaterY, tankW - 2, tankBot - curWaterY - 1);
  // Glowing delta band between original emerald laser line and raised water surface
  if (risePx > 1.5) {
    ctx.fillStyle = isDark ? 'rgba(56, 189, 248, 0.34)' : 'rgba(14, 165, 233, 0.28)';
    ctx.fillRect(rightTankX + shelfW + 1, curWaterY, tankW - shelfW - 2, refWaterY - curWaterY);
  }
  // Sloped coastal rock shelf with geological strata lines
  ctx.fillStyle = isDark ? '#475569' : '#64748b';
  ctx.beginPath();
  ctx.moveTo(rightTankX + 1, tankBot - 1);
  ctx.lineTo(rightTankX + 1, shelfY);
  ctx.lineTo(rightTankX + shelfW, shelfY + 2);
  ctx.lineTo(rightTankX + shelfW + 10, tankBot - 1);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.22)' : 'rgba(241,245,249,0.28)';
  ctx.lineWidth = 1;
  for (let s = 1; s <= 3; s += 1) {
    const sy = shelfY + ((tankBot - shelfY) * s) / 4;
    ctx.beginPath();
    ctx.moveTo(rightTankX + 2, sy);
    ctx.lineTo(rightTankX + shelfW + s * 2.4, sy + 2);
    ctx.stroke();
  }
  // Faceted continental glacier sitting flush on rock shelf (melts completely at >= 99%)
  if (slr.landIceMeltPct < 99) {
    const landIceScale = Math.max(0.10, 1 - slr.landIceMeltPct / 100);
    const lIceW = (shelfW - 6) * landIceScale;
    const lIceH = tankH * 0.24 * landIceScale;
    drawFacetedLandGlacier(ctx, rightTankX + 4, shelfY + 1, lIceW, lIceH);
  }
  // Meniscus highlight sheen on raised water surface
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(rightTankX + shelfW + 2, curWaterY);
  ctx.lineTo(rightTankX + tankW - 2, curWaterY);
  ctx.stroke();
  // Translucent meltwater cascade + droplets flowing from glacier shelf into sea
  if (slr.landIceMeltPct > 0) {
    const casW = 4 + (slr.landIceMeltPct / 100) * 6;
    const casGrad = ctx.createLinearGradient(0, shelfY, 0, curWaterY);
    casGrad.addColorStop(0, 'rgba(224, 242, 254, 0.72)');
    casGrad.addColorStop(1, 'rgba(56, 189, 248, 0.42)');
    ctx.fillStyle = casGrad;
    const midY = shelfY + (curWaterY - shelfY) * 0.45;
    ctx.beginPath();
    ctx.moveTo(rightTankX + shelfW - 2, shelfY + 2);
    ctx.bezierCurveTo(rightTankX + shelfW + 3, midY, rightTankX + shelfW + 6, midY, rightTankX + shelfW + 6, curWaterY + 1);
    ctx.lineTo(rightTankX + shelfW + 6 + casW, curWaterY + 1);
    ctx.bezierCurveTo(rightTankX + shelfW + 7 + casW * 0.6, midY, rightTankX + shelfW + 4 + casW * 0.4, midY, rightTankX + shelfW + 2, shelfY + 2);
    ctx.closePath();
    ctx.fill();

    const rCount = Math.max(3, Math.round((slr.landIceMeltPct / 100) * RUNOFF_N));
    ctx.fillStyle = '#bae6fd';
    for (let i = 0; i < rCount; i += 1) {
      const t = (runoffSeed[i * 2 + 1] + anim * 0.75) % 1;
      const rx = rightTankX + shelfW + 4 + runoffSeed[i * 2] * 14;
      const ry = shelfY + t * Math.max(4, curWaterY - shelfY - 2);
      ctx.beginPath(); ctx.arc(rx, ry, 2.0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
    ctx.lineWidth = 1.1;
    const rippleR = 5 + ((anim * 12) % 9);
    ctx.beginPath();
    ctx.ellipse(rightTankX + shelfW + 10, curWaterY + 1, rippleR, 1.8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawGlassBeaker(ctx, rightTankX, tankTop, tankBot, tankW, isDark);

  // Continuous Emerald Reference Water Laser Line (0.0 mm datum across BOTH tanks)
  ctx.save();
  ctx.strokeStyle = isDark ? '#34d399' : '#059669';
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(leftTankX - 10, refWaterY);
  ctx.lineTo(rightTankX + tankW + 10, refWaterY);
  ctx.stroke();
  ctx.setLineDash([]);
  // Small emerald triangular datum pointers on outer walls
  ctx.fillStyle = isDark ? '#34d399' : '#059669';
  ctx.beginPath();
  ctx.moveTo(leftTankX - 12, refWaterY - 4);
  ctx.lineTo(leftTankX - 12, refWaterY + 4);
  ctx.lineTo(leftTankX - 4, refWaterY);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(rightTankX + tankW + 12, refWaterY - 4);
  ctx.lineTo(rightTankX + tankW + 12, refWaterY + 4);
  ctx.lineTo(rightTankX + tankW + 4, refWaterY);
  ctx.closePath();
  ctx.fill();

  // Vertical rise bracket on right tank outer wall comparing curWaterY vs emerald datum
  if (risePx > 2) {
    const bx = rightTankX + tankW + 14;
    ctx.strokeStyle = isDark ? '#38bdf8' : '#0284c7';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(bx - 3, refWaterY);
    ctx.lineTo(bx + 3, refWaterY);
    ctx.moveTo(bx, refWaterY);
    ctx.lineTo(bx, curWaterY);
    ctx.moveTo(bx - 3, curWaterY);
    ctx.lineTo(bx + 3, curWaterY);
    ctx.stroke();
  }
  ctx.restore();

  // Lower half: WebGL2 3D Gulf of Thailand coastal plain SLR diorama (graceful 2D fallback in Node)
  const coastTop = tankBot + Math.max(22, h * 0.06);
  const coastBot = y + h - 42;
  const gulfRect = { x: x + 8, y: coastTop, w: w - 16, h: Math.max(92, coastBot - coastTop) };
  const gulf3D = opts.preferDiagram2D ? { rendered: false } : renderGulfSlrDiorama3D(ctx, gulfRect, slr, sc, opts.camera3d || {}, anim, { isDark, dpr: opts.dpr || 1 });
  if (gulf3D.rendered) {
    const a = gulf3D.anchors;
    const fs = narrow ? 9.5 : 11;
    const queue = [
      { text: narrow ? 'น้ำแข็งทะเล: +0.0 mm' : 'น้ำแข็งในทะเล (Sea Ice): +0.0 mm', sx: leftTankX + tankW / 2, sy: tankTop - 12, priority: 1, opts: { fontSize: fs, tier: 'primary' } },
      { text: narrow ? `น้ำแข็งบก +${slr.totalSlrMm} mm` : `พืดน้ำแข็งบก + ขยายตัว: +${slr.totalSlrMm} mm`, sx: rightTankX + tankW / 2, sy: tankTop - 12, priority: 1, opts: { fontSize: fs, tier: 'primary' } },
      { text: 'Δ = +0.0 mm', sx: leftTankX + tankW + (gap * 0.5), sy: refWaterY - 9, priority: 2, opts: { color: isDark ? '#34d399' : '#059669', fontSize: narrow ? 8.5 : 9.5, weight: '700', tier: 'primary' } },
      { text: 'หลักอาร์คิมิดีส: น้ำคงที่', sx: leftTankX + tankW / 2, sy: tankBot + 12, priority: 2, opts: { fontSize: fs - 0.5, tier: 'primary' } },
      { text: `บก +${slr.landIceContributionMm} • น้ำอุ่น +${slr.thermalExpansionMm}`, sx: rightTankX + tankW / 2, sy: tankBot + 12, priority: 2, opts: { fontSize: fs - 0.5, tier: 'primary' } },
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
    if (!narrow && a.mangrove.visible) queue.push({ text: 'ป่าชายเลน', sx: a.mangrove.sx, sy: a.mangrove.sy, priority: 2, opts: { color: isDark ? '#6ee7b7' : '#047857', fontSize: 9.5, weight: '600', tier: 'primary' } });
    if (!narrow && a.house.visible) queue.push({ text: 'บ้านชายฝั่ง', sx: a.house.sx, sy: a.house.sy, priority: 2, opts: { fontSize: 9.5, tier: 'primary' } });
    flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 2, maxY: y + h - 2 }, { isDark, palette: pal, minGap: 4, dropSecondary: false });
    return { sc, slr, droppedLabels: 0, pillRects: 0 };
  }

  // Fallback 2D Gulf shoreline cross-section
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

  // Organic mangroves standing on shoreline (flush)
  drawOrganicFoliageCluster(ctx, coastL + coastW * 0.42, landBaseY + 3, 28, isDark);
  drawOrganicFoliageCluster(ctx, coastL + coastW * 0.49, landBaseY, 24, isDark);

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
