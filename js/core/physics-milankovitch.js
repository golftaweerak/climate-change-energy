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

/**
 * Computes Milankovitch orbital forcing parameters and 65°N summer insolation anomaly.
 * - Eccentricity e ∈ [0.005, 0.058] (natural 100 kyr cycle; present ≈ 0.0167)
 * - Obliquity ε ∈ [0°, 30°] (natural 41 kyr cycle 22.1°–24.5°; present ≈ 23.44°)
 * - Precession ω ∈ [0°, 360°] (26 kyr cycle; 0° = Polaris, 180° = Vega)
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
  // When NH summer coincides with perihelion (ω=180° / Vega) and obliquity is high -> strongest 65°N summer insolation
  const dObliq = obliquityDeg - 23.44;
  const obliqEffectWm2 = dObliq * 11.4; // ~±13.7 W/m² across 22.1°–24.5°
  const precessEccWm2 = (eccentricity / 0.0167) * vegaFactor * 28.0;
  const insolation65N = 480 + obliqEffectWm2 + precessEccWm2;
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
    const prec = ((kyr / 26) * 360) % 360;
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
