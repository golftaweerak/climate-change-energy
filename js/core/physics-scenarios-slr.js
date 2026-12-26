/**
 * Pure Physics Module — Mode 4: SSP Scenarios (1850–2100), Custom Policy,
 * Ocean Acidification & Sea-Level Rise (Archimedes' Principle)
 * Zero DOM / Canvas imports. Safe for Node.js unit tests.
 */

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

function round2(v) {
  return Math.round(v * 100) / 100;
}

export const SSP_PROFILES = {
  ssp119: { id: 'ssp119', labelTh: 'SSP1-1.9 (ปล่อยสุทธิศูนย์)', co2_2100: 393, peakCo2: 444, peakDt: 1.56, dt_2100: 1.4, netGt_2100: -4.2, color: '#10b981' },
  ssp245: { id: 'ssp245', labelTh: 'SSP2-4.5 (ปานกลาง)', co2_2100: 603, dt_2100: 2.7, netGt_2100: 9.5, color: '#3b82f6' },
  ssp370: { id: 'ssp370', labelTh: 'SSP3-7.0 (ปล่อยสูง)', co2_2100: 867, dt_2100: 3.6, netGt_2100: 62.0, color: '#f59e0b' },
  ssp585: { id: 'ssp585', labelTh: 'SSP5-8.5 (เชื้อเพลิงฟอสซิลสูงมาก)', co2_2100: 1135, dt_2100: 4.4, netGt_2100: 96.0, color: '#ef4444' }
};

/**
 * Smooth C¹-continuous overshoot-and-decline curve over t ∈ [0, 1].
 * Passes through (0, startVal), gently rises to peakVal around t≈0.36, and settles cleanly at (1, endVal).
 */
function smoothOvershoot(startVal, peakVal, endVal, t) {
  if (t <= 0) return startVal;
  if (t >= 1) return endVal;
  const peakT = 0.36;
  if (t <= peakT) {
    const u = t / peakT;
    const ease = Math.sin((u * Math.PI) / 2);
    return startVal + (peakVal - startVal) * ease;
  }
  const u = (t - peakT) / (1 - peakT);
  const ease = 0.5 * (1 - Math.cos(u * Math.PI));
  return peakVal + (endVal - peakVal) * ease;
}

export function computeScenarioAtYear(raw = {}) {
  const scenarioId = raw.scenarioId || 'ssp245';
  const year = clamp(Number(raw.year ?? 2025), 1850, 2100);
  const emissionCutPct = clamp(Number(raw.emissionCutPct ?? 40), 0, 100);
  const forestSinkPct = clamp(Number(raw.forestSinkPct ?? 35), 0, 100);

  let profile = SSP_PROFILES[scenarioId];
  if (!profile) {
    const cutNorm = emissionCutPct / 100;
    const forestNorm = forestSinkPct / 100;
    const mitigationScore = clamp(cutNorm * 0.80 + forestNorm * 0.32, 0, 1.05);
    const customCo22100 = raw.customCo22100 !== undefined && raw.emissionCutPct === undefined && raw.forestSinkPct === undefined
      ? clamp(Number(raw.customCo22100), 350, 1250)
      : clamp(1090 - mitigationScore * 705, 360, 1140);
    const dt2100 = clamp(4.35 - mitigationScore * 3.22, 1.25, 4.6);
    const netGt = clamp(96 * (1 - cutNorm * 1.08) - forestNorm * 16, -24, 98);
    profile = {
      id: 'custom',
      labelTh: 'กำหนดนโยบายเอง',
      co2_2100: customCo22100,
      peakCo2: customCo22100 < 422 ? 436 : undefined,
      peakDt: dt2100 < 1.6 ? Math.max(dt2100 + 0.08, 1.48) : undefined,
      dt_2100: dt2100,
      landIce_2100: clamp(170 + (customCo22100 - 350) * 0.56, 130, 680),
      netGt_2100: netGt,
      color: '#a855f7'
    };
  }

  let co2Ppm;
  let deltaTC;
  let netCarbonGtYr;
  if (year <= 2024) {
    const t = (year - 1850) / (2024 - 1850);
    const curve = Math.pow(t, 2.2);
    co2Ppm = 285 + (422 - 285) * curve;
    deltaTC = 1.25 * Math.pow(t, 1.9);
    netCarbonGtYr = 1.0 + 36.0 * Math.pow(t, 2.0);
  } else {
    const t = (year - 2024) / (2100 - 2024);
    if (profile.peakCo2 !== undefined) {
      co2Ppm = smoothOvershoot(422, profile.peakCo2, profile.co2_2100, t);
    } else {
      co2Ppm = 422 + (profile.co2_2100 - 422) * Math.pow(t, 1.25);
    }
    if (profile.peakDt !== undefined) {
      deltaTC = smoothOvershoot(1.25, profile.peakDt, profile.dt_2100, t);
    } else {
      deltaTC = 1.25 + (profile.dt_2100 - 1.25) * Math.pow(t, 0.95);
    }
    netCarbonGtYr = 37.0 + (profile.netGt_2100 - 37.0) * t;
  }

  // Ocean surface pH drop due to CO2 dissolution (H2O + CO2 <-> H2CO3 <-> H+ + HCO3-)
  const oceanPh = clamp(8.20 - 0.52 * Math.log(Math.max(280, co2Ppm) / 280) / Math.log(1135 / 280), 7.55, 8.20);
  const coralBleachingRiskPct = clamp((deltaTC - 0.7) * 32 + (8.10 - oceanPh) * 140, 0, 100);
  const coralHealthPct = clamp(100 - coralBleachingRiskPct, 0, 100);
  const shellThicknessPct = clamp(Math.round(100 - ((8.20 - oceanPh) / 0.52) * 58), 32, 100);

  return {
    scenarioId: profile.id,
    labelTh: profile.labelTh,
    year: Math.round(year),
    co2Ppm: round1(co2Ppm),
    deltaTC: round2(deltaTC),
    oceanPh: round2(oceanPh),
    coralBleachingRiskPct: Math.round(coralBleachingRiskPct),
    coralHealthPct: Math.round(coralHealthPct),
    shellThicknessPct,
    netCarbonGtYr: round1(netCarbonGtYr),
    emissionCutPct: round1(emissionCutPct),
    forestSinkPct: round1(forestSinkPct),
    color: profile.color
  };
}

export function computeScenarioSeries(scenarioId = 'ssp245', customOpts = 603, stepYears = 10) {
  const opts = typeof customOpts === 'object' && customOpts !== null
    ? customOpts
    : { customCo22100: customOpts };
  const out = [];
  for (let yr = 1850; yr <= 2100; yr += stepYears) {
    out.push(computeScenarioAtYear({ scenarioId, year: yr, ...opts }));
  }
  return out;
}

/**
 * Sea-level rise component breakdown.
 * Archimedes' Principle: floating Sea Ice melt adds strictly 0.0 mm directly to sea level.
 */
export function computeSeaLevelRise(raw = {}) {
  const seaIceMeltPct = clamp(Number(raw.seaIceMeltPct ?? 40), 0, 100);
  const landIceMeltPct = clamp(Number(raw.landIceMeltPct ?? 25), 0, 100);
  const deltaTC = clamp(Number(raw.deltaTC ?? 1.5), 0, 6.0);

  const seaIceContributionMm = 0; // Strictly 0.0 mm (Archimedes' principle)
  const landIceContributionMm = landIceMeltPct * 16.0;
  const thermalExpansionMm = deltaTC * 115.0;
  const totalSlrMm = seaIceContributionMm + landIceContributionMm + thermalExpansionMm;
  const totalSlrCm = round1(totalSlrMm / 10);
  const gulfInlandIntrusionM = Math.round(totalSlrMm * 0.65);

  let riskLevelTh = 'ต่ำ';
  let impactTh = 'ชายฝั่งอ่าวไทยตอนบนยังมีแนวป้องกันรองรับได้';
  if (totalSlrMm >= 600) {
    riskLevelTh = 'วิกฤตสูง';
    impactTh = 'พื้นที่ลุ่มอ่าวไทยตอนบน (สมุทรปราการ–สมุทรสงคราม–บางขุนเทียน) เสี่ยงน้ำท่วมขังและน้ำเค็มรุกสูงมาก';
  } else if (totalSlrMm >= 300) {
    riskLevelTh = 'สูง';
    impactTh = 'ชายฝั่งอ่าวไทยตอนบนถูกกัดเซาะรุนแรงขึ้น หนุนน้ำทะเลช่วงน้ำเกิดสูงกว่าเดิมชัดเจน';
  } else if (totalSlrMm >= 150) {
    riskLevelTh = 'ปานกลาง';
    impactTh = 'เริ่มเห็นการกัดเซาะชายฝั่งและน้ำทะเลหนุนในพื้นที่ต่ำปากแม่น้ำเจ้าพระยา';
  }

  return {
    seaIceMeltPct: round1(seaIceMeltPct),
    landIceMeltPct: round1(landIceMeltPct),
    deltaTC: round2(deltaTC),
    seaIceContributionMm: 0,
    landIceContributionMm: round1(landIceContributionMm),
    thermalExpansionMm: round1(thermalExpansionMm),
    totalSlrMm: round1(totalSlrMm),
    totalSlrCm,
    gulfInlandIntrusionM,
    gulfOfThailandImpact: { riskLevelTh, impactTh }
  };
}
