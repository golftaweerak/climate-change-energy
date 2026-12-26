/**
 * Mode 2 Renderer — 2A: 3D Milankovitch Orbit & Precession Cone | 2B: Volcano SO2 & Plate Tectonics
 * Strictly ZERO ctx.roundRect calls on the stage canvas (Zero Pill-Badge Rule).
 */

import { computeMilankovitchState, computeVolcanoImpact, computeTectonicClimate } from '../core/physics-milankovitch.js?v=3';
import { getCleanLabelColors, flushCleanLabels, drawCleanLabel } from './backdrop.js?v=3';

function project3D(pt, cx, cy, yawRad, pitchRad, scale) {
  const cyaw = Math.cos(yawRad);
  const syaw = Math.sin(yawRad);
  const cp = Math.cos(pitchRad);
  const sp = Math.sin(pitchRad);

  const x1 = pt.x * cyaw + pt.z * syaw;
  const z1 = -pt.x * syaw + pt.z * cyaw;
  const y2 = pt.y * cp - z1 * sp;
  const z2 = pt.y * sp + z1 * cp;
  const f = 5.2;
  const persp = f / Math.max(1.2, f - z2 * 0.45);
  return { sx: cx + x1 * scale * persp, sy: cy - y2 * scale * persp, z: z2 };
}

function render2AMilankovitch(ctx, stageRect, state, camera, timeSec, opts) {
  const isDark = opts.isDark !== false;
  const pal = getCleanLabelColors(isDark);
  const mil = computeMilankovitchState(state);
  const { x, y, w, h } = stageRect;
  const narrow = w < 600;
  const cx = Math.max(x + 24 + w * 0.46, x + w * 0.50);
  const cy = y + h * 0.49;
  const scale = Math.max(54, Math.min(w * 0.30, h * 0.36)) * (camera.zoom || 1);
  const yaw = ((camera.yawDeg || 28) * Math.PI) / 180;
  const pitch = ((camera.pitchDeg || 30) * Math.PI) / 180;

  // Exaggerate visual eccentricity slightly so students clearly see 0.005 vs 0.058
  const visE = Math.min(0.42, mil.eccentricity * 6.5);
  const a = 1.15;
  const b = a * Math.sqrt(1 - visE * visE);
  const cFocus = a * visE;

  // Orbit ellipse
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(56, 189, 248, 0.62)' : 'rgba(2, 132, 199, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i <= 96; i += 1) {
    const th = (i / 96) * Math.PI * 2;
    const p = project3D({ x: Math.cos(th) * a, y: 0, z: Math.sin(th) * b }, cx, cy, yaw, pitch, scale);
    if (i === 0) ctx.moveTo(p.sx, p.sy);
    else ctx.lineTo(p.sx, p.sy);
  }
  ctx.stroke();

  // Reference circular dashed orbit for comparison
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.25)' : 'rgba(71, 85, 105, 0.25)';
  ctx.setLineDash([5, 5]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= 72; i += 1) {
    const th = (i / 72) * Math.PI * 2;
    const p = project3D({ x: Math.cos(th) * a, y: 0, z: Math.sin(th) * a }, cx, cy, yaw, pitch, scale);
    if (i === 0) ctx.moveTo(p.sx, p.sy);
    else ctx.lineTo(p.sx, p.sy);
  }
  ctx.stroke();
  ctx.restore();

  // Sun at one focus (+cFocus, 0, 0)
  const sunP = project3D({ x: cFocus, y: 0, z: 0 }, cx, cy, yaw, pitch, scale);
  const sunR = narrow ? 15 : 20;
  ctx.save();
  const sGlow = ctx.createRadialGradient(sunP.sx, sunP.sy, 4, sunP.sx, sunP.sy, sunR * 2.4);
  sGlow.addColorStop(0, 'rgba(254, 240, 138, 0.96)');
  sGlow.addColorStop(0.45, 'rgba(245, 158, 11, 0.45)');
  sGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = sGlow;
  ctx.beginPath();
  ctx.arc(sunP.sx, sunP.sy, sunR * 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(sunP.sx, sunP.sy, sunR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Perihelion & Aphelion points
  const periP = project3D({ x: a, y: 0, z: 0 }, cx, cy, yaw, pitch, scale);
  const aphP = project3D({ x: -a, y: 0, z: 0 }, cx, cy, yaw, pitch, scale);

  // Hold paused Earth at fixed perihelion (orbAngle = 0) so precession visibly tilts North Pole toward/away from Sun!
  const orbAngle = state.playing ? (timeSec * 0.55) % (Math.PI * 2) : 0;
  const ex = Math.cos(orbAngle) * a;
  const ez = Math.sin(orbAngle) * b;
  const earthP = project3D({ x: ex, y: 0, z: ez }, cx, cy, yaw, pitch, scale);
  const earthR = narrow ? 12 : 16;

  // Axis tilt & precession cone
  const tiltRad = (mil.obliquityDeg * Math.PI) / 180;
  const precRad = (mil.precessionDeg * Math.PI) / 180;
  const axisVec = {
    x: Math.sin(tiltRad) * Math.cos(precRad),
    y: Math.cos(tiltRad),
    z: Math.sin(tiltRad) * Math.sin(precRad)
  };
  const axisLen = 0.52;
  const nPole = project3D({ x: ex + axisVec.x * axisLen, y: axisVec.y * axisLen, z: ez + axisVec.z * axisLen }, cx, cy, yaw, pitch, scale);
  const sPole = project3D({ x: ex - axisVec.x * axisLen, y: -axisVec.y * axisLen, z: ez - axisVec.z * axisLen }, cx, cy, yaw, pitch, scale);

  // Precession circle halo above Earth's north pole
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(251, 191, 36, 0.58)' : 'rgba(217, 119, 6, 0.65)';
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i <= 48; i += 1) {
    const phi = (i / 48) * Math.PI * 2;
    const p = project3D({
      x: ex + Math.sin(tiltRad) * Math.cos(phi) * axisLen,
      y: Math.cos(tiltRad) * axisLen,
      z: ez + Math.sin(tiltRad) * Math.sin(phi) * axisLen
    }, cx, cy, yaw, pitch, scale);
    if (i === 0) ctx.moveTo(p.sx, p.sy);
    else ctx.lineTo(p.sx, p.sy);
  }
  ctx.stroke();
  ctx.restore();

  // Earth body (half-lit toward Sun)
  const dirToSun = { x: sunP.sx - earthP.sx, y: sunP.sy - earthP.sy };
  const sunAng = Math.atan2(dirToSun.y, dirToSun.x);
  ctx.save();
  ctx.fillStyle = isDark ? '#0f172a' : '#334155';
  ctx.beginPath();
  ctx.arc(earthP.sx, earthP.sy, earthR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0ea5e9';
  ctx.beginPath();
  ctx.arc(earthP.sx, earthP.sy, earthR, sunAng - Math.PI / 2, sunAng + Math.PI / 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = isDark ? '#38bdf8' : '#0284c7';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(earthP.sx, earthP.sy, earthR, 0, Math.PI * 2);
  ctx.stroke();

  // Earth tilted axis line
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(sPole.sx, sPole.sy);
  ctx.lineTo(nPole.sx, nPole.sy);
  ctx.stroke();
  ctx.restore();

  // Small anchor dots for perihelion/aphelion
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath(); ctx.arc(periP.sx, periP.sy, 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath(); ctx.arc(aphP.sx, aphP.sy, 3, 0, Math.PI * 2); ctx.fill();

  const showSec = state.layers?.showSecondaryLabels !== false;
  const queue = [
    { text: `ใกล้สุด ${mil.perihelionAU} AU`, sx: periP.sx, sy: periP.sy + 34, priority: 1, opts: { fontSize: narrow ? 10 : 11, tier: 'primary' } },
    { text: `ไกลสุด ${mil.aphelionAU} AU`, sx: aphP.sx, sy: aphP.sy + 20, priority: 1, opts: { fontSize: narrow ? 10 : 11, tier: 'primary' } },
    { text: `ชี้${mil.poleStarTh}`, sx: nPole.sx, sy: nPole.sy - 14, priority: 1, opts: { fontSize: narrow ? 10.5 : 11.5, tier: 'primary' } },
    { text: `65°N ฤดูร้อน: ${mil.insolation65N} W/m² (${mil.deltaInsolation65N >= 0 ? '+' : ''}${mil.deltaInsolation65N})`, sx: x + w * 0.5, sy: y + h - 18, priority: 1, opts: { fontSize: narrow ? 10 : 12, tier: 'primary' } }
  ];
  if (showSec && !narrow) {
    queue.push({ text: 'วงกลมเทียบ (e = 0)', sx: aphP.sx + 20, sy: aphP.sy - 28, priority: 2, opts: { fontSize: 10, tier: 'secondary' } });
  }
  flushCleanLabels(ctx, queue, { minX: x + 10, maxX: x + w - 10, minY: y + 6, maxY: y + h - 6 }, { isDark, palette: pal, minGap: 6, dropSecondary: narrow });
  return { mil, droppedLabels: 0, pillRects: 0 };
}

function render2BVolcano(ctx, stageRect, state, timeSec, opts) {
  const isDark = opts.isDark !== false;
  const pal = getCleanLabelColors(isDark);
  const vol = computeVolcanoImpact({ so2Mt: state.so2Mt, yearsSinceEruption: state.volcanoYear });
  const { x, y, w, h } = stageRect;
  const groundY = y + h * 0.74;
  const tropoY = y + h * 0.44;
  const stratoY = y + h * 0.22;
  const vx = x + w * 0.34;
  const peakY = groundY - h * 0.24;

  // Stratosphere sulfate aerosol veil
  if (vol.veilOpacity > 0.01) {
    const vg = ctx.createLinearGradient(0, stratoY, 0, tropoY);
    vg.addColorStop(0, `rgba(148, 163, 184, ${(vol.veilOpacity * 0.95).toFixed(3)})`);
    vg.addColorStop(1, `rgba(148, 163, 184, ${(vol.veilOpacity * 0.25).toFixed(3)})`);
    ctx.fillStyle = vg;
    ctx.fillRect(x + 12, stratoY, w - 24, tropoY - stratoY);
  }

  // Boundary lines
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.35)' : 'rgba(71, 85, 105, 0.35)';
  ctx.setLineDash([6, 5]);
  ctx.beginPath(); ctx.moveTo(x + 12, tropoY); ctx.lineTo(x + w - 12, tropoY); ctx.stroke();
  ctx.restore();

  // Incoming & reflected sunlight through veil
  const beamX = x + w * 0.68;
  const transmitAlpha = Math.max(0.25, 1 - vol.veilOpacity * 1.1);
  ctx.save();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(beamX, y + 18); ctx.lineTo(beamX, stratoY + 12); ctx.stroke();
  // Dimmed beam continuing down
  ctx.strokeStyle = `rgba(245, 158, 11, ${transmitAlpha.toFixed(2)})`;
  ctx.lineWidth = Math.max(2, 8 * transmitAlpha);
  ctx.beginPath(); ctx.moveTo(beamX, stratoY + 12); ctx.lineTo(beamX, groundY); ctx.stroke();
  // Reflected back upward from aerosol veil
  if (vol.veilOpacity > 0.02) {
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = Math.max(2, 6 * vol.veilOpacity * 2);
    ctx.beginPath(); ctx.moveTo(beamX, stratoY + 12); ctx.lineTo(beamX + 52, y + 18); ctx.stroke();
  }
  ctx.restore();

  // Volcano silhouette
  ctx.save();
  const mg = ctx.createLinearGradient(0, peakY, 0, groundY);
  mg.addColorStop(0, isDark ? '#475569' : '#64748b');
  mg.addColorStop(1, isDark ? '#1e293b' : '#334155');
  ctx.fillStyle = mg;
  ctx.beginPath();
  ctx.moveTo(vx - w * 0.16, groundY);
  ctx.lineTo(vx - 18, peakY);
  ctx.lineTo(vx + 18, peakY);
  ctx.lineTo(vx + w * 0.16, groundY);
  ctx.closePath();
  ctx.fill();

  // Eruption plume reaching stratosphere
  const plumeAlpha = Math.max(0.2, Math.min(0.85, state.so2Mt / 35));
  const sway = state.playing ? Math.sin(timeSec * 2.5) * 6 : 0;
  const pg = ctx.createLinearGradient(vx, peakY, vx, stratoY);
  pg.addColorStop(0, `rgba(239, 68, 68, ${(plumeAlpha * 0.65).toFixed(2)})`);
  pg.addColorStop(0.4, `rgba(148, 163, 184, ${plumeAlpha.toFixed(2)})`);
  pg.addColorStop(1, `rgba(203, 213, 225, ${(plumeAlpha * 0.72).toFixed(2)})`);
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.moveTo(vx - 12, peakY + 2);
  ctx.bezierCurveTo(vx - 26, peakY - 40, vx - 70 + sway, stratoY + 30, vx - 105 + sway, stratoY + 8);
  ctx.lineTo(vx + 115 + sway, stratoY + 8);
  ctx.bezierCurveTo(vx + 65 + sway, stratoY + 30, vx + 26, peakY - 40, vx + 12, peakY + 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Ground strip
  ctx.fillStyle = isDark ? '#064e3b' : '#059669';
  ctx.fillRect(x + 12, groundY, w - 24, y + h - groundY - 12);

  // Timeline bar (0–5 years)
  const tlX = x + 36;
  const tlW = w - 72;
  const tlY = groundY + (y + h - groundY - 12) * 0.45;
  ctx.strokeStyle = isDark ? 'rgba(226, 232, 240, 0.35)' : 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(tlX, tlY); ctx.lineTo(tlX + tlW, tlY); ctx.stroke();
  const markX = tlX + (vol.yearsSinceEruption / 5) * tlW;
  ctx.fillStyle = '#34d399';
  ctx.beginPath(); ctx.arc(markX, tlY, 6, 0, Math.PI * 2); ctx.fill();

  const queue = [
    { text: 'ม่านละอองซัลเฟต (สตราโตสเฟียร์)', sx: x + w * 0.36, sy: stratoY - 12, priority: 1, opts: { fontSize: 11, tier: 'primary' } },
    { text: 'โทรโพพอส', sx: x + 22, sy: tropoY - 10, priority: 2, opts: { fontSize: 10.5, tier: 'secondary', align: 'left' } },
    { text: `บังแสง ${vol.solarDimPct}%`, sx: beamX + 64, sy: stratoY + 4, priority: 1, opts: { fontSize: 11, tier: 'primary', align: 'left' } },
    { text: `ปีที่ ${vol.yearsSinceEruption.toFixed(1)} / 5.0 • ΔT ≈ ${vol.deltaTC}°C`, sx: x + w * 0.5, sy: tlY + 20, priority: 1, opts: { fontSize: 12, tier: 'primary', color: '#f8fafc', haloColor: '#060b19e6' } }
  ];
  flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 4, maxY: y + h - 4 }, { isDark, palette: pal, minGap: 6, dropSecondary: w < 600 });
  return { vol, droppedLabels: 0, pillRects: 0 };
}

function render2BTectonic(ctx, stageRect, state, opts) {
  const isDark = opts.isDark !== false;
  const pal = getCleanLabelColors(isDark);
  const tec = computeTectonicClimate(state.tectonicMode);
  const { x, y, w, h } = stageRect;
  const cx = x + w * 0.5;
  const cy = y + h * 0.46;
  const r = Math.max(68, Math.min(w * 0.28, h * 0.33));

  // Ocean disc
  ctx.save();
  const og = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.2, r * 0.1, cx, cy, r);
  og.addColorStop(0, isDark ? '#0369a1' : '#38bdf8');
  og.addColorStop(1, isDark ? '#082f49' : '#0284c7');
  ctx.fillStyle = og;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  if (tec.mode === 'pangaea') {
    // Supercontinent Pangaea + dry interior
    ctx.fillStyle = '#059669';
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.04, cy, r * 0.50, r * 0.68, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.02, cy + r * 0.02, r * 0.31, r * 0.45, -0.15, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Dispersed modern continents + polar Antarctica
    ctx.fillStyle = '#10b981';
    const blobs = [
      [-0.45, -0.25, 0.22, 0.28], [-0.30, 0.25, 0.14, 0.24],
      [0.12, -0.28, 0.24, 0.22], [0.16, 0.12, 0.18, 0.25],
      [0.44, -0.22, 0.26, 0.20], [0.46, 0.28, 0.15, 0.12]
    ];
    for (const [bx, by, rx, ry] of blobs) {
      ctx.beginPath();
      ctx.ellipse(cx + bx * r, cy + by * r, rx * r, ry * r, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.88, r * 0.46, r * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = isDark ? 'rgba(56, 189, 248, 0.45)' : 'rgba(2, 132, 199, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const queue = [
    { text: tec.titleTh, sx: cx, sy: cy - r - 18, priority: 1, opts: { fontSize: 12.5, tier: 'primary' } },
    { text: `ความแห้งแล้งใจกลางทวีป ${tec.interiorAridityPct}% • การถ่ายเทความร้อนมหาสมุทร ${tec.oceanHeatTransportPct}%`, sx: cx, sy: cy + r + 22, priority: 1, opts: { fontSize: w < 600 ? 10.5 : 11.5, tier: 'primary' } }
  ];
  flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 4, maxY: y + h - 4 }, { isDark, palette: pal, minGap: 6, dropSecondary: false });
  return { tec, droppedLabels: 0, pillRects: 0 };
}

export function renderMode2Milankovitch(ctx, stageRect, state, camera3d, timeSec, opts = {}) {
  if (state.mode2SubView === '2B') {
    if (state.mode2BFocus === 'tectonic') {
      return render2BTectonic(ctx, stageRect, state, opts);
    }
    return render2BVolcano(ctx, stageRect, state, timeSec, opts);
  }
  return render2AMilankovitch(ctx, stageRect, state, camera3d, timeSec, opts);
}
