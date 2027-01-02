/**
 * Live Analytical Charts Renderer (4 Cards with Dashed Reference Baselines)
 */

import { computeEnergyBudget, BASELINE_PARAMS } from '../core/physics-energy-budget.js?v=51';
import {
  computeMilankovitchState,
  computeMilankovitchSeries,
  computeVolcanoImpact,
  computeVolcanoSeries,
  computeIceCore800KyrSeries,
  computePaleoProxyState
} from '../core/physics-milankovitch.js?v=51';
import { computeFeedbackSystem } from '../core/physics-feedbacks.js?v=51';
import { computeScenarioSeries, computeScenarioAtYear, SSP_PROFILES } from '../core/physics-scenarios-slr.js?v=51';

function prepCanvas(canvas, isDark) {
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(260, Math.round(rect.width || 420));
  const h = Math.max(190, Math.round(rect.height || 230));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = isDark ? 'rgba(9, 17, 30, 0.92)' : 'rgba(248, 250, 252, 0.96)';
  ctx.fillRect(0, 0, w, h);
  return { ctx, w, h, ink: isDark ? '#e2e8f0' : '#1e293b', muted: isDark ? '#94a3b8' : '#475569', grid: isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.12)' };
}

function drawBudgetChart(canvas, state, isDark) {
  const c = prepCanvas(canvas, isDark);
  if (!c) return;
  const { ctx, w, h, ink, muted, grid } = c;
  const base = computeEnergyBudget(BASELINE_PARAMS);
  const cur = computeEnergyBudget(state);

  const items = [
    { label: w < 420 ? 'อากาศ' : 'สะท้อนอากาศ', b: base.reflectedAir, v: cur.reflectedAir, col: '#fde047' },
    { label: w < 420 ? 'เมฆ' : 'สะท้อนเมฆ', b: base.reflectedCloud, v: cur.reflectedCloud, col: '#facc15' },
    { label: w < 420 ? 'ผิว' : 'สะท้อนผิว', b: base.reflectedSurface, v: cur.reflectedSurface, col: '#eab308' },
    { label: w < 420 ? 'ดูด(อา.)' : 'ดูดกลืนอากาศ', b: base.absorbedAtmo, v: cur.absorbedAtmo, col: '#fb923c' },
    { label: w < 420 ? 'ดูด(ผิว)' : 'ดูดกลืนผิว', b: base.absorbedSurface, v: cur.absorbedSurface, col: '#f59e0b' },
    { label: w < 420 ? 'แผ่ LW' : 'แผ่อวกาศ LW', b: base.outgoingLW, v: cur.outgoingLW, col: '#ef4444' }
  ];

  const pad = { l: 42, r: 16, t: 18, b: 36 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const peak = Math.max(92, ...items.map((it) => Math.max(it.v, it.b)));
  const maxV = Math.ceil((peak * 1.14) / 20) * 20;
  ctx.font = '500 10px Sarabun, sans-serif';
  ctx.strokeStyle = grid;
  for (let v = 0; v <= maxV; v += 20) {
    const gy = pad.t + ph - (v / maxV) * ph;
    ctx.beginPath(); ctx.moveTo(pad.l, gy); ctx.lineTo(w - pad.r, gy); ctx.stroke();
    ctx.fillStyle = muted; ctx.textAlign = 'right'; ctx.fillText(`${v}`, pad.l - 6, gy + 3);
  }

  const slotW = pw / items.length;
  items.forEach((it, i) => {
    const x = pad.l + i * slotW + slotW * 0.18;
    const bw = slotW * 0.64;
    const vh = Math.max(2, (Math.min(maxV, it.v) / maxV) * ph);
    const bh = (it.b / maxV) * ph;
    ctx.fillStyle = it.col;
    ctx.fillRect(x, pad.t + ph - vh, bw, vh);
    // Dashed baseline marker
    ctx.save();
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.72)' : 'rgba(15,23,42,0.68)';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x - 2, pad.t + ph - bh); ctx.lineTo(x + bw + 2, pad.t + ph - bh); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.fillText(`${it.v}`, x + bw / 2, pad.t + ph - vh - 4);
    ctx.fillStyle = muted; ctx.fillText(it.label, x + bw / 2, h - 14);
  });
}

function drawMilankovitchChart(canvas, state, isDark) {
  const c = prepCanvas(canvas, isDark);
  if (!c) return;
  const { ctx, w, h, ink, muted, grid } = c;
  const series = computeMilankovitchSeries(80);
  const volSeries = computeVolcanoSeries(state.so2Mt, 40);
  const pad = { l: 44, r: 16, t: 18, b: 30 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;

  if (state.mode2SubView === '2C') {
    const ice = computeIceCore800KyrSeries(80);
    const curKyr = state.paleoKyr ?? 20;
    const curProxy = computePaleoProxyState({ proxyType: state.paleoProxy || 'ice-core', sampleKyr: curKyr });
    const cPad = { l: 44, r: 42, t: 18, b: 42 };
    const cpw = w - cPad.l - cPad.r;
    const cph = h - cPad.t - cPad.b;
    ctx.font = '500 10px Sarabun, sans-serif';
    ctx.strokeStyle = grid;
    for (const v of [160, 235, 310]) {
      const gy = cPad.t + cph - ((v - 160) / 150) * cph;
      ctx.beginPath(); ctx.moveTo(cPad.l, gy); ctx.lineTo(w - cPad.r, gy); ctx.stroke();
      ctx.fillStyle = muted; ctx.textAlign = 'right'; ctx.fillText(`${v}`, cPad.l - 6, gy + 3);
    }
    for (const k of [0, 200, 400, 600, 800]) {
      const gx = cPad.l + (k / 800) * cpw;
      ctx.fillStyle = muted; ctx.textAlign = 'center'; ctx.fillText(`${k}`, gx, cPad.t + cph + 13);
    }
    ctx.strokeStyle = '#10b981'; ctx.lineWidth = 2.0;
    ctx.beginPath();
    ice.forEach((d, i) => {
      const px = cPad.l + (d.kyr / 800) * cpw;
      const py = cPad.t + cph - ((d.co2Ppm - 160) / 150) * cph;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ice.forEach((d, i) => {
      const px = cPad.l + (d.kyr / 800) * cpw;
      const py = cPad.t + cph - ((d.deltaTC + 10) / 14) * cph;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    // Right Y-axis ticks for ΔT (°C)
    ctx.fillStyle = isDark ? '#fbbf24' : '#b45309';
    ctx.textAlign = 'left';
    for (const dt of [-10, -3, 4]) {
      const gy = cPad.t + cph - ((dt + 10) / 14) * cph;
      ctx.fillText(`${dt > 0 ? '+' : ''}${dt}°C`, w - cPad.r + 4, gy + 3);
    }
    // Live current-state marker dot & vertical guide
    const mx = cPad.l + (Math.max(0, Math.min(800, curKyr)) / 800) * cpw;
    const my = cPad.t + cph - ((Math.max(160, Math.min(310, curProxy.co2Ppm)) - 160) / 150) * cph;
    ctx.save();
    ctx.strokeStyle = '#fde047';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(mx, cPad.t); ctx.lineTo(mx, cPad.t + cph); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#10b981';
    ctx.strokeStyle = isDark ? '#0f172a' : '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(mx, my, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.fillStyle = ink; ctx.font = '500 10px Sarabun, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(w < 420 ? '0–800 พันปี: CO₂ (เขียว/ppm) vs ΔT (ส้ม)' : 'แกนน้ำแข็ง 0–800 พันปีก่อน: CO₂ (เขียว, ppm) vs ΔT (ส้ม)', w / 2, h - 8);
    return;
  }

  if (state.mode2SubView === '2B' && state.mode2BFocus === 'volcano') {
    const minT = Math.min(-0.8, ...volSeries.map((d) => d.deltaTC)) - 0.1;
    const curVol = computeVolcanoImpact({ so2Mt: state.so2Mt, yearsSinceEruption: state.volcanoYear });
    const vPad = { l: 48, r: 16, t: 18, b: 42 };
    const vpw = w - vPad.l - vPad.r;
    const vph = h - vPad.t - vPad.b;
    ctx.font = '500 10px Sarabun, sans-serif';
    ctx.strokeStyle = grid;
    const yTicks = [0, minT / 2, minT];
    yTicks.forEach((tv) => {
      const gy = vPad.t + 6 + (tv / minT) * (vph - 12);
      ctx.beginPath(); ctx.moveTo(vPad.l, gy); ctx.lineTo(w - vPad.r, gy); ctx.stroke();
      ctx.fillStyle = muted; ctx.textAlign = 'right';
      ctx.fillText(`${tv === 0 ? '0' : tv.toFixed(1)}°`, vPad.l - 6, gy + 3);
    });
    for (let yr = 0; yr <= 5; yr += 1) {
      const gx = vPad.l + (yr / 5) * vpw;
      ctx.fillStyle = muted; ctx.textAlign = 'center'; ctx.fillText(`${yr}`, gx, vPad.t + vph + 13);
    }
    // Baseline 0 °C
    ctx.save(); ctx.strokeStyle = muted; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(vPad.l, vPad.t + 6); ctx.lineTo(w - vPad.r, vPad.t + 6); ctx.stroke(); ctx.restore();
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.2;
    ctx.beginPath();
    volSeries.forEach((d, i) => {
      const px = vPad.l + (d.year / 5) * vpw;
      const py = vPad.t + 6 + (d.deltaTC / minT) * (vph - 12);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    // Live current-state marker dot
    const vx = vPad.l + (Math.max(0, Math.min(5, curVol.yearsSinceEruption)) / 5) * vpw;
    const vy = vPad.t + 6 + (curVol.deltaTC / minT) * (vph - 12);
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(vx, vPad.t + 6); ctx.lineTo(vx, vPad.t + vph); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = isDark ? '#0f172a' : '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(vx, vy, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.fillStyle = ink; ctx.font = '500 10.5px Sarabun, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`ผลต่างอุณหภูมิหลังภูเขาไฟระเบิด (ปี, SO₂ = ${state.so2Mt} Mt)`, w / 2, h - 8);
    return;
  }

  const curMil = computeMilankovitchState(state);
  const mPad = { l: 44, r: 16, t: 18, b: 42 };
  const mpw = w - mPad.l - mPad.r;
  const mph = h - mPad.t - mPad.b;
  const vals = series.map((d) => d.insolation65N);
  const rawMin = Math.min(420, curMil.insolation65N, ...vals);
  const rawMax = Math.max(545, curMil.insolation65N, ...vals);
  const rawSpan = Math.max(40, rawMax - rawMin);
  const minV = Math.floor(rawMin - rawSpan * 0.05);
  const maxV = Math.ceil(rawMax + rawSpan * 0.20);
  ctx.font = '500 10px Sarabun, sans-serif';
  ctx.strokeStyle = grid;
  for (let v = 440; v <= Math.floor(maxV / 40) * 40; v += 40) {
    const gy = mPad.t + mph - ((v - minV) / (maxV - minV)) * mph;
    ctx.beginPath(); ctx.moveTo(mPad.l, gy); ctx.lineTo(w - mPad.r, gy); ctx.stroke();
    ctx.fillStyle = muted; ctx.textAlign = 'right'; ctx.fillText(`${v}`, mPad.l - 6, gy + 3);
  }
  for (const k of [0, 25, 50, 75, 100]) {
    const gx = mPad.l + (k / 100) * mpw;
    ctx.fillStyle = muted; ctx.textAlign = 'center'; ctx.fillText(`${k}`, gx, mPad.t + mph + 13);
  }
  const baseY = mPad.t + mph - ((480 - minV) / (maxV - minV)) * mph;
  ctx.save(); ctx.strokeStyle = muted; ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(mPad.l, baseY); ctx.lineTo(w - mPad.r, baseY); ctx.stroke(); ctx.restore();

  ctx.strokeStyle = '#10b981'; ctx.lineWidth = 2.2;
  ctx.beginPath();
  series.forEach((d, i) => {
    const px = mPad.l + (d.kyr / 100) * mpw;
    const py = mPad.t + mph - ((d.insolation65N - minV) / (maxV - minV)) * mph;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  // Live current-state marker dot at (0, curMil.insolation65N)
  const mx = mPad.l;
  const my = mPad.t + mph - ((curMil.insolation65N - minV) / (maxV - minV)) * mph;
  ctx.fillStyle = '#fbbf24';
  ctx.strokeStyle = isDark ? '#0f172a' : '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(mx, my, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  ctx.fillStyle = ink; ctx.font = '500 10px Sarabun, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(w < 420 ? '0–100 พันปี (จุดทอง = ค่าปัจจุบัน)' : '0 – 100 พันปีก่อน (เส้นประ = 480 W/m², จุดทอง = ค่าปัจจุบัน)', w / 2, h - 8);
}

function drawFeedbackChart(canvas, state, isDark) {
  const c = prepCanvas(canvas, isDark);
  if (!c) return;
  const { ctx, w, h, ink, muted, grid } = c;
  const fb = computeFeedbackSystem(state);
  const isNarrow = w < 520;
  const pad = { l: isNarrow ? 142 : 162, r: 28, t: 16, b: 36 };
  const pw = w - pad.l - pad.r;
  const minL = -3.6;
  const maxL = 2.2;
  const xOf = (val) => pad.l + ((Math.max(minL, Math.min(maxL, val)) - minL) / (maxL - minL)) * pw;
  const zeroX = xOf(0);
  const rowH = (h - pad.t - pad.b) / fb.breakdown.length;

  ctx.font = '500 10px Sarabun, sans-serif';
  ctx.strokeStyle = grid;
  for (const tv of [-3, -2, -1, 0, 1, 2]) {
    const gx = xOf(tv);
    ctx.beginPath(); ctx.moveTo(gx, pad.t); ctx.lineTo(gx, h - pad.b); ctx.stroke();
    ctx.fillStyle = muted; ctx.textAlign = 'center';
    ctx.fillText(`${tv > 0 ? '+' : ''}${tv}`, gx, h - pad.b + 12);
  }

  ctx.strokeStyle = muted;
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(zeroX, pad.t); ctx.lineTo(zeroX, h - pad.b); ctx.stroke();

  fb.breakdown.forEach((it, i) => {
    const ry = pad.t + i * rowH + rowH * 0.5;
    const x1 = xOf(Math.min(0, it.lambda));
    const x2 = xOf(Math.max(0, it.lambda));
    ctx.fillStyle = it.lambda < 0 ? '#38bdf8' : '#ef4444';
    ctx.fillRect(x1, ry - 6.5, Math.max(1.5, x2 - x1), 13);
    const lbl = (isNarrow && it.key === 'highCirrus')
      ? 'เมฆสูงเซอร์รัส (กัก IR)'
      : it.labelTh;
    ctx.fillStyle = ink; ctx.font = '500 10px Sarabun, sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(lbl, pad.l - 8, ry + 3);
    const valStr = `${it.lambda >= 0 ? '+' : ''}${it.lambda.toFixed(2)}`;
    if (it.lambda < 0 && (x1 - pad.l) < 36) {
      if ((x2 - x1) >= 34) {
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        ctx.fillText(valStr, (x1 + x2) * 0.5, ry + 3);
      } else {
        ctx.fillStyle = muted;
        ctx.textAlign = 'left';
        ctx.fillText(valStr, Math.min(w - 4, x2 + 4), ry + 3);
      }
    } else {
      ctx.fillStyle = muted;
      ctx.textAlign = it.lambda < 0 ? 'right' : 'left';
      const vx = it.lambda < 0 ? Math.max(pad.l + 2, x1 - 4) : Math.min(w - 4, x2 + 4);
      ctx.fillText(valStr, vx, ry + 3);
    }
  });

  // Live Σλ diamond marker on axis baseline
  const sumX = xOf(fb.netLambda);
  const sumY = h - pad.b;
  ctx.save();
  ctx.fillStyle = '#fbbf24';
  ctx.strokeStyle = isDark ? '#0f172a' : '#ffffff';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(sumX, sumY - 5);
  ctx.lineTo(sumX + 5, sumY);
  ctx.lineTo(sumX, sumY + 5);
  ctx.lineTo(sumX - 5, sumY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = ink; ctx.font = '500 10px Sarabun, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`Σλ = ${fb.netLambda >= 0 ? '+' : ''}${fb.netLambda.toFixed(2)} W/(m²·K) • ขยาย ×${fb.gainFactor.toFixed(2)}`, pad.l + pw / 2, h - 8);
}

function drawSSPChart(canvas, state, isDark) {
  const c = prepCanvas(canvas, isDark);
  if (!c) return;
  const { ctx, w, h, ink, muted, grid } = c;
  const pad = { l: 42, r: 16, t: 18, b: 42 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;

  ctx.font = '500 10px Sarabun, sans-serif';
  ctx.strokeStyle = grid;
  for (let t = 0; t <= 5; t += 1) {
    const gy = pad.t + ph - (t / 5.6) * ph;
    ctx.beginPath(); ctx.moveTo(pad.l, gy); ctx.lineTo(w - pad.r, gy); ctx.stroke();
    ctx.fillStyle = muted; ctx.textAlign = 'right'; ctx.fillText(`+${t}°C`, pad.l - 6, gy + 3);
  }
  for (const yr of [1850, 1900, 1950, 2000, 2050, 2100]) {
    const gx = pad.l + ((yr - 1850) / 250) * pw;
    ctx.fillStyle = muted; ctx.textAlign = 'center'; ctx.fillText(`${yr}`, gx, pad.t + ph + 13);
  }

  for (const id of Object.keys(SSP_PROFILES)) {
    const series = computeScenarioSeries(id, undefined, 10);
    const active = id === state.scenarioId;
    ctx.save();
    ctx.strokeStyle = SSP_PROFILES[id].color;
    ctx.lineWidth = active ? 2.8 : 1.3;
    if (!active) ctx.setLineDash([4, 4]);
    ctx.beginPath();
    series.forEach((pt, i) => {
      const px = pad.l + ((pt.year - 1850) / 250) * pw;
      const py = pad.t + ph - (Math.min(5.6, pt.deltaTC) / 5.6) * ph;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();
  }
  // Custom policy curve driven by live emissionCutPct & forestSinkPct
  {
    const active = state.scenarioId === 'custom';
    ctx.save();
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = active ? 2.8 : 1.5;
    if (!active) ctx.setLineDash([4, 4]);
    ctx.beginPath();
    let started = false;
    for (let yr = 1850; yr <= 2100; yr += 10) {
      const pt = computeScenarioAtYear({
        scenarioId: 'custom',
        year: yr,
        emissionCutPct: state.emissionCutPct,
        forestSinkPct: state.forestSinkPct
      });
      const px = pad.l + ((pt.year - 1850) / 250) * pw;
      const py = pad.t + ph - (Math.min(5.6, pt.deltaTC) / 5.6) * ph;
      if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Live current-state marker dot & subtle vertical guide
  const curPt = computeScenarioAtYear({
    scenarioId: state.scenarioId,
    year: state.year,
    emissionCutPct: state.emissionCutPct,
    forestSinkPct: state.forestSinkPct
  });
  const cx = pad.l + ((Math.max(1850, Math.min(2100, state.year)) - 1850) / 250) * pw;
  const cy = pad.t + ph - (Math.min(5.6, Math.max(0, curPt.deltaTC)) / 5.6) * ph;
  const curCol = state.scenarioId === 'custom' ? '#a855f7' : (SSP_PROFILES[state.scenarioId]?.color || '#fbbf24');
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(226,232,240,0.45)' : 'rgba(15,23,42,0.35)';
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(cx, pad.t); ctx.lineTo(cx, pad.t + ph); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = curCol;
  ctx.strokeStyle = isDark ? '#0f172a' : '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  ctx.fillStyle = ink; ctx.font = '500 10px Sarabun, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`ค.ศ. 1850–2100 • ปี ${state.year}: +${curPt.deltaTC.toFixed(2)}°C`, w / 2, h - 8);
}

export function renderLiveCharts(state, isDark = true) {
  drawBudgetChart(document.getElementById('ccChartBudget'), state, isDark);
  drawMilankovitchChart(document.getElementById('ccChartMilankovitch'), state, isDark);
  drawFeedbackChart(document.getElementById('ccChartFeedbacks'), state, isDark);
  drawSSPChart(document.getElementById('ccChartSSP'), state, isDark);
}
