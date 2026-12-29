/**
 * Live Analytical Charts Renderer (4 Cards with Dashed Reference Baselines)
 */

import { computeEnergyBudget, BASELINE_PARAMS } from '../core/physics-energy-budget.js?v=24';
import { computeMilankovitchSeries, computeVolcanoSeries, computeIceCore800KyrSeries } from '../core/physics-milankovitch.js?v=24';
import { computeFeedbackSystem } from '../core/physics-feedbacks.js?v=24';
import { computeScenarioSeries, computeScenarioAtYear, SSP_PROFILES } from '../core/physics-scenarios-slr.js?v=24';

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
  const maxV = 85;
  ctx.font = '500 10px Sarabun, sans-serif';
  ctx.strokeStyle = grid;
  for (let v = 0; v <= 80; v += 20) {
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
    ctx.strokeStyle = grid;
    for (let i = 0; i <= 4; i += 1) {
      const gy = pad.t + (i / 4) * ph;
      ctx.beginPath(); ctx.moveTo(pad.l, gy); ctx.lineTo(w - pad.r, gy); ctx.stroke();
    }
    ctx.strokeStyle = '#10b981'; ctx.lineWidth = 2.0;
    ctx.beginPath();
    ice.forEach((d, i) => {
      const px = pad.l + (d.kyr / 800) * pw;
      const py = pad.t + ph - ((d.co2Ppm - 160) / 150) * ph;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ice.forEach((d, i) => {
      const px = pad.l + (d.kyr / 800) * pw;
      const py = pad.t + ph - ((d.deltaTC + 10) / 14) * ph;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.fillStyle = ink; ctx.font = '500 10px Sarabun, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(w < 420 ? '0–800 พันปี: CO₂ (เขียว) vs ΔT (ส้ม)' : 'แกนน้ำแข็ง 0–800 พันปีก่อน: CO₂ (เขียว) vs ΔT (ส้ม)', w / 2, h - 10);
    return;
  }

  if (state.mode2SubView === '2B' && state.mode2BFocus === 'volcano') {
    const minT = Math.min(-0.8, ...volSeries.map((d) => d.deltaTC)) - 0.1;
    ctx.strokeStyle = grid;
    for (let i = 0; i <= 4; i += 1) {
      const gy = pad.t + (i / 4) * ph;
      ctx.beginPath(); ctx.moveTo(pad.l, gy); ctx.lineTo(w - pad.r, gy); ctx.stroke();
    }
    // Baseline 0 °C
    ctx.save(); ctx.strokeStyle = muted; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(pad.l, pad.t + 6); ctx.lineTo(w - pad.r, pad.t + 6); ctx.stroke(); ctx.restore();
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.2;
    ctx.beginPath();
    volSeries.forEach((d, i) => {
      const px = pad.l + (d.year / 5) * pw;
      const py = pad.t + 6 + (d.deltaTC / minT) * (ph - 12);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.fillStyle = ink; ctx.font = '500 10.5px Sarabun, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`ผลต่างอุณหภูมิหลังภูเขาไฟระเบิด (SO₂ = ${state.so2Mt} Mt)`, w / 2, h - 10);
    return;
  }

  const vals = series.map((d) => d.insolation65N);
  const rawMin = Math.min(420, ...vals);
  const rawMax = Math.max(545, ...vals);
  const rawSpan = Math.max(40, rawMax - rawMin);
  const minV = Math.floor(rawMin - rawSpan * 0.05);
  const maxV = Math.ceil(rawMax + rawSpan * 0.20);
  ctx.strokeStyle = grid;
  for (let v = 440; v <= Math.floor(maxV / 40) * 40; v += 40) {
    const gy = pad.t + ph - ((v - minV) / (maxV - minV)) * ph;
    ctx.beginPath(); ctx.moveTo(pad.l, gy); ctx.lineTo(w - pad.r, gy); ctx.stroke();
    ctx.fillStyle = muted; ctx.font = '500 10px Sarabun, sans-serif'; ctx.textAlign = 'right'; ctx.fillText(`${v}`, pad.l - 6, gy + 3);
  }
  const baseY = pad.t + ph - ((480 - minV) / (maxV - minV)) * ph;
  ctx.save(); ctx.strokeStyle = muted; ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(pad.l, baseY); ctx.lineTo(w - pad.r, baseY); ctx.stroke(); ctx.restore();

  ctx.strokeStyle = '#10b981'; ctx.lineWidth = 2.2;
  ctx.beginPath();
  series.forEach((d, i) => {
    const px = pad.l + (d.kyr / 100) * pw;
    const py = pad.t + ph - ((d.insolation65N - minV) / (maxV - minV)) * ph;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.fillStyle = ink; ctx.textAlign = 'center';
  ctx.fillText(w < 420 ? '0–100 พันปี (ประ = 480 W/m²)' : '0 – 100 พันปีก่อน (เส้นประ = ปัจจุบัน 480 W/m²)', w / 2, h - 10);
}

function drawFeedbackChart(canvas, state, isDark) {
  const c = prepCanvas(canvas, isDark);
  if (!c) return;
  const { ctx, w, h, ink, muted, grid } = c;
  const fb = computeFeedbackSystem(state);
  const isNarrow = w < 520;
  const pad = { l: isNarrow ? 150 : 166, r: 22, t: 18, b: 22 };
  const pw = w - pad.l - pad.r;
  const zeroX = pad.l + pw * 0.56;
  const scale = pw * 0.14;
  const rowH = (h - pad.t - pad.b) / fb.breakdown.length;

  ctx.strokeStyle = muted;
  ctx.beginPath(); ctx.moveTo(zeroX, pad.t); ctx.lineTo(zeroX, h - pad.b); ctx.stroke();

  fb.breakdown.forEach((it, i) => {
    const ry = pad.t + i * rowH + rowH * 0.5;
    const bw = Math.min(pw * 0.45, Math.abs(it.lambda) * scale);
    ctx.fillStyle = it.lambda < 0 ? '#38bdf8' : '#ef4444';
    ctx.fillRect(it.lambda < 0 ? zeroX - bw : zeroX, ry - 7, bw, 14);
    const lbl = (isNarrow && it.key === 'highCirrus')
      ? 'เมฆสูงเซอร์รัส (กัก IR)'
      : it.labelTh;
    ctx.fillStyle = ink; ctx.font = '500 10px Sarabun, sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(lbl, pad.l - 8, ry + 3);
  });
  ctx.strokeStyle = grid;
}

function drawSSPChart(canvas, state, isDark) {
  const c = prepCanvas(canvas, isDark);
  if (!c) return;
  const { ctx, w, h, ink, muted, grid } = c;
  const pad = { l: 42, r: 16, t: 18, b: 30 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;

  ctx.strokeStyle = grid;
  for (let t = 0; t <= 5; t += 1) {
    const gy = pad.t + ph - (t / 5) * ph;
    ctx.beginPath(); ctx.moveTo(pad.l, gy); ctx.lineTo(w - pad.r, gy); ctx.stroke();
    ctx.fillStyle = muted; ctx.font = '500 10px Sarabun, sans-serif'; ctx.textAlign = 'right'; ctx.fillText(`+${t}°C`, pad.l - 6, gy + 3);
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
      const py = pad.t + ph - (Math.min(5, pt.deltaTC) / 5) * ph;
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
      const py = pad.t + ph - (Math.min(5, pt.deltaTC) / 5) * ph;
      if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.fillText('ค.ศ. 1850 – 2100 (เส้นทึบ = ฉากทัศน์ที่เลือก)', w / 2, h - 10);
}

export function renderLiveCharts(state, isDark = true) {
  drawBudgetChart(document.getElementById('ccChartBudget'), state, isDark);
  drawMilankovitchChart(document.getElementById('ccChartMilankovitch'), state, isDark);
  drawFeedbackChart(document.getElementById('ccChartFeedbacks'), state, isDark);
  drawSSPChart(document.getElementById('ccChartSSP'), state, isDark);
}
