/**
 * Pure Physics Module — Mode 2: Milankovitch Cycles, Stratospheric Volcanic Aerosols & Tectonic Geography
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

function round3(v) {
  return Math.round(v * 1000) / 1000;
}

export const AXIAL_PRECESSION_KYR = 25.8;
export const CLIMATIC_PRECESSION_KYR = 21.7;

/**
 * Computes Milankovitch orbital forcing parameters and 65°N summer insolation anomaly.
 * - Eccentricity e ∈ [0.005, 0.058] (natural 100 kyr cycle; present ≈ 0.0167)
 * - Obliquity ε ∈ [0°, 30°] (natural 41 kyr cycle 22.1°–24.5°; present ≈ 23.44°)
 * - Precession ω ∈ [0°, 360°] (axial precession ~25.8 kyr; climatic precession ~21.7 kyr governs 65°N insolation; 0° = Polaris, 180° = Vega)
 */
export function computeMilankovitchState(raw = {}) {
  const eccentricity = clamp(Number(raw.eccentricity ?? 0.0167), 0.005, 0.058);
  const obliquityDeg = clamp(Number(raw.obliquityDeg ?? 23.44), 0, 30);
  const precessionDeg = ((Number(raw.precessionDeg ?? 0) % 360) + 360) % 360;

  const perihelionAU = 1 - eccentricity;
  const aphelionAU = 1 + eccentricity;
  // Solar flux S ∝ 1 / r²
  const perihelionFluxPct = (1 / (perihelionAU * perihelionAU)) * 100;
  const aphelionFluxPct = (1 / (aphelionAU * aphelionAU)) * 100;
  const fluxRatio = (aphelionAU * aphelionAU) / (perihelionAU * perihelionAU);

  // Precession pole star indicator
  const pRad = (precessionDeg * Math.PI) / 180;
  const vegaFactor = (1 - Math.cos(pRad)) / 2; // 0 at Polaris (0°), 1 at Vega (180°)
  const poleStarTh = precessionDeg < 60 || precessionDeg > 300
    ? 'ดาวเหนือ (Polaris)'
    : (precessionDeg > 120 && precessionDeg < 240 ? 'ดาวเวกา (Vega)' : 'ระหว่างดาวเหนือ–เวกา');

  // 65°N summer solstice insolation (baseline ≈ 480 W/m² at present e=0.0167, ε=23.44°, ω=0°)
  // True orbital mechanics:
  // - Annual-mean flux scales with 1 / sqrt(1 - e²)
  // - At ω = 0° (Polaris), NH summer is near aphelion: increasing e COOLs 65°N summer (favors ice sheets)
  // - At ω = 180° (Vega), NH summer is near perihelion: increasing e WARMs 65°N summer strongly
  const annualMeanFactor = 1 / Math.sqrt(1 - eccentricity * eccentricity);
  const baseAnnualFactor = 1 / Math.sqrt(1 - 0.0167 * 0.0167);
  const annualDeltaWm2 = 340.25 * (annualMeanFactor - baseAnnualFactor);
  const dObliq = obliquityDeg - 23.44;
  const obliqEffectWm2 = dObliq * 11.4; // ~±13.7 W/m² across 22.1°–24.5°
  const precessEccWm2 = (-eccentricity * Math.cos(pRad) - (-0.0167)) * 780;
  const insolation65N = 480 + obliqEffectWm2 + precessEccWm2 + annualDeltaWm2;
  const deltaInsolation65N = insolation65N - 480;

  // Seasonal contrast index (0..100+): grows strongly with obliquity
  const seasonalContrast = clamp((obliquityDeg / 23.44) * 58 + (eccentricity / 0.058) * 18 + vegaFactor * 14, 0, 120);

  // NH summer position relative to perihelion
  const nhSummerNearPerihelion = vegaFactor > 0.65;
  const iceSheetTendencyTh = deltaInsolation65N < -10
    ? 'เอื้อต่อยุคน้ำแข็ง (ฤดูร้อนซีกเหนือเย็น หิมะสะสมข้ามปี)'
    : (deltaInsolation65N > 10 ? 'เอื้อต่อช่วงอบอุ่น (หิมะฤดูหนาวละลายเร็ว)' : 'ใกล้เคียงภูมิอากาศปัจจุบัน');

  return {
    eccentricity: round3(eccentricity),
    obliquityDeg: round2(obliquityDeg),
    precessionDeg: round1(precessionDeg),
    perihelionAU: round3(perihelionAU),
    aphelionAU: round3(aphelionAU),
    perihelionFluxPct: round1(perihelionFluxPct),
    aphelionFluxPct: round1(aphelionFluxPct),
    fluxRatio: round3(fluxRatio),
    annualMeanFactor: Math.round(annualMeanFactor * 10000) / 10000,
    vegaFactor: round3(vegaFactor),
    poleStarTh,
    insolation65N: round1(insolation65N),
    deltaInsolation65N: round1(deltaInsolation65N),
    seasonalContrast: round1(seasonalContrast),
    nhSummerNearPerihelion,
    iceSheetTendencyTh,
    isExtremeTilt: obliquityDeg < 22.1 || obliquityDeg > 24.5
  };
}

/**
 * Generates a 0–100 kyr curve of 65°N summer insolation showing the 3 Milankovitch cycles combined.
 */
export function computeMilankovitchSeries(steps = 100) {
  const out = [];
  for (let i = 0; i <= steps; i += 1) {
    const kyr = (i / steps) * 100;
    const e = 0.028 + 0.022 * Math.cos((2 * Math.PI * kyr) / 100);
    const eps = 23.3 + 1.2 * Math.cos((2 * Math.PI * kyr) / 41);
    const prec = ((kyr / CLIMATIC_PRECESSION_KYR) * 360) % 360;
    const st = computeMilankovitchState({ eccentricity: e, obliquityDeg: eps, precessionDeg: prec });
    out.push({ kyr: round1(kyr), insolation65N: st.insolation65N, e: st.eccentricity, eps: st.obliquityDeg });
  }
  return out;
}

/**
 * Stratospheric volcanic SO2 -> sulfate aerosol veil impact (calibrated to Mt. Pinatubo 1991: ~20 Mt SO2 -> -0.5 °C peak at ~1.2 yr).
 */
export function computeVolcanoImpact(raw = {}) {
  const so2Mt = clamp(Number(raw.so2Mt ?? 20), 0, 100);
  const years = clamp(Number(raw.yearsSinceEruption ?? 1.2), 0, 5);

  // Peak normalized to 1.0 at years ≈ 1.05 yr for Pinatubo 1991 (~20 Mt SO2 -> -0.52 °C peak, lasts 1-3 yr)
  const rawEnv = years <= 0 ? 0 : Math.pow(years, 0.95) * Math.exp(-years / 1.1);
  const peakNorm = Math.pow(1.045, 0.95) * Math.exp(-1.045 / 1.1);
  const envelope = rawEnv / peakNorm;
  const peakCooling = -0.52 * (so2Mt / 20);
  const deltaTC = clamp(peakCooling * envelope, -3.2, 0);
  const veilOpacity = clamp((so2Mt / 20) * 0.42 * envelope, 0, 0.9);
  const solarDimPct = clamp(Math.abs(deltaTC) * 3.8, 0, 18);

  return {
    so2Mt: round1(so2Mt),
    yearsSinceEruption: round2(years),
    deltaTC: round2(deltaTC),
    peakCoolingC: round2(peakCooling),
    veilOpacity: round3(veilOpacity),
    solarDimPct: round1(solarDimPct),
    phaseTh: years < 0.2
      ? 'เพิ่งปะทุ: พ่น SO₂ สู่ชั้นสตราโตสเฟียร์'
      : (years <= 2.6 ? 'ม่านละอองซัลเฟตแผ่ทั่วโลก บังรังสีอาทิตย์' : 'ละอองซัลเฟตค่อยๆ ตกลง อุณหภูมิฟื้นตัว')
  };
}

export function computeVolcanoSeries(so2Mt = 20, steps = 50) {
  const out = [];
  for (let i = 0; i <= steps; i += 1) {
    const yr = (i / steps) * 5;
    const st = computeVolcanoImpact({ so2Mt, yearsSinceEruption: yr });
    out.push({ year: round2(yr), deltaTC: st.deltaTC, veilOpacity: st.veilOpacity });
  }
  return out;
}

/**
 * Plate tectonics climate comparison: Pangaea supercontinent vs Modern continents.
 */
export function computeTectonicClimate(mode = 'modern') {
  if (mode === 'pangaea') {
    return {
      mode: 'pangaea',
      titleTh: 'มหาทวีปพันเจีย (~250 ล้านปีก่อน)',
      interiorAridityPct: 74,
      oceanHeatTransportPct: 48,
      polarIceRiskTh: 'ต่ำถึงปานกลาง',
      summaryTh: 'แผ่นดินรวมเป็นผืนเดียวขนาดมหึมา ความชื้นจากทะเลเข้าไม่ถึงใจกลางทวีป เกิดทะเลทรายกว้างใหญ่และฤดูกาลสุดขั้ว'
    };
  }
  return {
    mode: 'modern',
    titleTh: 'ทวีปปัจจุบัน',
    interiorAridityPct: 31,
    oceanHeatTransportPct: 82,
    polarIceRiskTh: 'สูง (มีทวีปแอนตาร์กติกาที่ขั้วโลกใต้)',
    summaryTh: 'ทวีปแยกกระจายเปิดช่องให้น้ำทะเลไหลเวียนถ่ายเทความร้อนได้ทั่วโลก แอนตาร์กติกาตั้งอยู่ที่ขั้วโลกใต้จึงเกิดพืดน้ำแข็งถาวร'
  };
}

// =========================================================================
// Mode 2C: 11-Year Sunspot Cycle, Maunder Minimum & Paleoclimate Proxies
// =========================================================================
export function computeSolarCycleState(raw = {}) {
  const maunderMode = Boolean(raw.maunderMode);
  const sunspotNumber = maunderMode ? 2 : clamp(Number(raw.sunspotNumber ?? 95), 0, 220);
  const tsiWm2 = round2(1360.55 + (sunspotNumber / 220) * 1.45); // ~0.11% swing (1360.55..1362.00)
  const tsiSwingPct = round2(((tsiWm2 - 1360.55) / 1361.0) * 100);
  // Radiative forcing ΔF = ΔTSI * (1 - 0.30) / 4 relative to long-term mean 1361.2 W/m²
  const solarForcingWm2 = round2(((tsiWm2 - 1361.2) / 4) * 0.70);
  const anthroForcingWm2 = 2.72; // IPCC AR6 modern anthropogenic GHG forcing benchmark
  const ratioAnthroToSolar = round1(anthroForcingWm2 / Math.max(0.12, Math.abs(solarForcingWm2)));

  return {
    maunderMode,
    sunspotNumber: Math.round(sunspotNumber),
    tsiWm2,
    tsiSwingPct,
    solarForcingWm2,
    anthroForcingWm2,
    ratioAnthroToSolar,
    summaryTh: maunderMode
      ? `ยุคต่ำสุดมอนเดอร์ (Maunder Minimum): จุดมืดแทบหมด TSI ${tsiWm2} W/m² (ΔF ${solarForcingWm2} W/m²)`
      : `จุดมืด ${Math.round(sunspotNumber)} • TSI ${tsiWm2} W/m² (แกว่ง ${tsiSwingPct}%) • ΔF ดวงอาทิตย์ ${solarForcingWm2 >= 0 ? '+' : ''}${solarForcingWm2} เทียบ GHG ยุคใหม่ +${anthroForcingWm2} W/m²`
  };
}

export function computeSolarCycleSeries(steps = 66) {
  const out = [];
  for (let i = 0; i <= steps; i += 1) {
    const year = round1((i / steps) * 33); // 3 full 11-year cycles
    const r = Math.max(0, 95 + 88 * Math.sin((2 * Math.PI * year) / 11 - Math.PI / 2));
    const st = computeSolarCycleState({ sunspotNumber: r });
    out.push({ year, sunspots: st.sunspotNumber, tsiWm2: st.tsiWm2, solarForcingWm2: st.solarForcingWm2 });
  }
  return out;
}

export function computeIceCore800KyrSeries(steps = 80) {
  const out = [];
  for (let i = 0; i <= steps; i += 1) {
    const kyr = round1((i / steps) * 800); // 0 = pre-industrial Holocene, 800 = 800 kyr BP
    // Asymmetric ~100 kyr glacial-interglacial sawtooth + 41 kyr obliquity modulation
    const saw100 = 0.55 * Math.cos((2 * Math.PI * (kyr - 5)) / 100) + 0.25 * Math.cos((4 * Math.PI * (kyr - 5)) / 100);
    const mod41 = 0.20 * Math.cos((2 * Math.PI * kyr) / 41);
    const norm = clamp((saw100 + mod41 + 0.85) / 1.80, 0, 1);
    const co2Ppm = Math.round(182 + norm * 100); // 182..282 ppm natural range
    const deltaTC = round1(-8.2 + norm * 10.0); // -8.2..+1.8 °C
    const d18OPermil = round1(-54.5 + norm * 7.7); // Antarctica δ18O proxy
    out.push({ kyr, co2Ppm, deltaTC, d18OPermil });
  }
  return out;
}

export function computePaleoProxyState(raw = {}) {
  const proxyType = ['ice-core', 'tree-rings', 'marine-coral'].includes(raw.proxyType) ? raw.proxyType : 'ice-core';
  const sampleKyr = clamp(Number(raw.sampleKyr ?? 20), 0, 800);
  const series = computeIceCore800KyrSeries(80);
  const idx = clamp(Math.round((sampleKyr / 800) * 80), 0, 80);
  const pt = series[idx];
  const isGlacial = pt.deltaTC < -2.5;

  if (proxyType === 'tree-rings') {
    const ringMm = round1(clamp(2.2 + pt.deltaTC * 0.16, 0.7, 3.8));
    return {
      proxyType,
      sampleKyr: pt.kyr,
      ringWidthMm: ringMm,
      deltaTC: pt.deltaTC,
      co2Ppm: pt.co2Ppm,
      d18OPermil: pt.d18OPermil,
      eraTh: isGlacial ? 'แห้งและหนาว (วงปีแคบ)' : 'อบอุ่นชุ่มชื้น (วงปีกว้าง)',
      noteTh: `ความกว้างวงปีเฉลี่ย ${ringMm} mm — วงปีกว้างสะท้อนปีอบอุ่นฝนดี วงปีแคบสะท้อนปีหนาวแล้ง`
    };
  }
  if (proxyType === 'marine-coral') {
    const heavyO18Index = round2(clamp(3.2 - pt.deltaTC * 0.18, 2.4, 5.1));
    return {
      proxyType,
      sampleKyr: pt.kyr,
      heavyO18Index,
      deltaTC: pt.deltaTC,
      co2Ppm: pt.co2Ppm,
      d18OPermil: pt.d18OPermil,
      eraTh: isGlacial ? 'พืดน้ำแข็งมาก (¹⁸O ในเปลือกสูง)' : 'ทะเลอุ่นน้ำแข็งน้อย (¹⁸O ต่ำ)',
      noteTh: `δ¹⁸O ฟอแรมินิเฟอราในตะกอนทะเล +${heavyO18Index}‰ — ยุคน้ำแข็งกักน้ำเบา ¹⁶O บนแผ่นดินทำให้ทะเลเหลือ ¹⁸O มาก`
    };
  }
  return {
    proxyType: 'ice-core',
    sampleKyr: pt.kyr,
    deltaTC: pt.deltaTC,
    co2Ppm: pt.co2Ppm,
    d18OPermil: pt.d18OPermil,
    eraTh: isGlacial ? 'ยุคน้ำแข็ง (Glacial)' : 'ยุครอบอุ่นคั่นกลาง (Interglacial)',
    noteTh: `เมื่อ ${pt.kyr} พันปีก่อน: ฟองอากาศ CO₂ = ${pt.co2Ppm} ppm • δ¹⁸O = ${pt.d18OPermil}‰ • ΔT ≈ ${pt.deltaTC >= 0 ? '+' : ''}${pt.deltaTC}°C (เทียบปัจจุบัน 422 ppm)`
  };
}
