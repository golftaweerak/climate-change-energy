/**
 * Pure Physics Module — Mode 3: Climate Feedback Loops & Cloud Radiative Effect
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

/**
 * Separates radiative effects of Low Clouds (1–2 km, optically thick SW reflectors -> net cooling)
 * vs High Cirrus Clouds (9–12 km, optically thin ice crystals trapping LW -> net warming).
 */
export function computeCloudRadiativeEffect(raw = {}) {
  const lowCloudPct = clamp(Number(raw.lowCloudPct ?? 50), 0, 100);
  const highCirrusPct = clamp(Number(raw.highCirrusPct ?? 30), 0, 100);

  // Low cumulus/stratocumulus (1-2 km): strong SW reflection, warm top emits LW close to surface T
  const lowSwWm2 = -0.14 * lowCloudPct; // at 50% -> -7.0 W/m²
  const lowLwWm2 = 0.045 * lowCloudPct; // at 50% -> +2.25 W/m²
  const lowNetWm2 = lowSwWm2 + lowLwWm2; // net cooling (< 0)

  // High cirrus (9-12 km): transmits SW easily, cold top traps LW strongly
  const highSwWm2 = -0.025 * highCirrusPct; // at 30% -> -0.75 W/m²
  const highLwWm2 = 0.115 * highCirrusPct; // at 30% -> +3.45 W/m²
  const highNetWm2 = highSwWm2 + highLwWm2; // net warming (> 0)

  const combinedNetWm2 = lowNetWm2 + highNetWm2;

  return {
    lowCloudPct: round1(lowCloudPct),
    highCirrusPct: round1(highCirrusPct),
    lowCloud: {
      swWm2: round2(lowSwWm2),
      lwWm2: round2(lowLwWm2),
      netWm2: round2(lowNetWm2)
    },
    highCirrus: {
      swWm2: round2(highSwWm2),
      lwWm2: round2(highLwWm2),
      netWm2: round2(highNetWm2)
    },
    combinedNetWm2: round2(combinedNetWm2)
  };
}

/**
 * Evaluates linear climate feedback balance:
 * ΔT_eq = -ΔF / λ_net, where λ_net = λ_planck + Σ λ_feedbacks (W·m⁻²·K⁻¹).
 * Negative λ = stabilizing (cooling / damping), positive λ = amplifying (warming).
 */
export function computeFeedbackSystem(raw = {}) {
  const enablePlanck = raw.enablePlanck !== false;
  const enableIceAlbedo = raw.enableIceAlbedo !== false;
  const enableWaterVapor = raw.enableWaterVapor !== false;
  const enablePermafrost = raw.enablePermafrost !== false;

  const co2Forcing = raw.co2Ppm !== undefined ? Math.max(0.1, 5.35 * Math.log(Math.max(280, Number(raw.co2Ppm)) / 280)) : null;
  const baseForcingWm2 = clamp(
    Number(raw.baseForcingWm2 !== undefined ? raw.baseForcingWm2 : (co2Forcing !== null ? co2Forcing : 3.7)),
    0.1,
    10.0
  );
  const iceAlbedoGain = clamp(Number(raw.iceAlbedoGain ?? 0.35), 0, 1.0);
  const waterVaporGain = clamp(Number(raw.waterVaporGain ?? 1.15), 0, 1.8);
  const permafrostGain = clamp(Number(raw.permafrostGain ?? 0.18), 0, 0.8);
  const lowCloudPct = clamp(Number(raw.lowCloudPct ?? 50), 0, 100);
  const highCirrusPct = clamp(Number(raw.highCirrusPct ?? 30), 0, 100);

  const lambdaPlanck = enablePlanck ? -3.2 : -0.6; // Physical floor when toggling Planck view off for illustration
  const lambdaIceAlbedo = enableIceAlbedo ? iceAlbedoGain : 0;
  const lambdaWaterVapor = enableWaterVapor ? waterVaporGain : 0;
  const lambdaPermafrost = enablePermafrost ? permafrostGain : 0;
  const lambdaLowCloud = -0.016 * (lowCloudPct - 50); // Relative to 50% baseline (cooling when low cloud increases)
  const lambdaHighCirrus = 0.018 * (highCirrusPct - 30); // Relative to 30% baseline (warming when cirrus increases)

  const lambdaSumPositive = lambdaIceAlbedo + lambdaWaterVapor + lambdaPermafrost + Math.max(0, lambdaHighCirrus) + Math.max(0, lambdaLowCloud);
  const lambdaSumNegative = lambdaPlanck + Math.min(0, lambdaLowCloud) + Math.min(0, lambdaHighCirrus);
  const netLambda = Math.min(-0.45, lambdaSumNegative + lambdaSumPositive);

  const noFeedbackDeltaTC = baseForcingWm2 / 3.2;
  const equilibriumDeltaTC = baseForcingWm2 / Math.abs(netLambda);
  const gainFactor = equilibriumDeltaTC / noFeedbackDeltaTC;

  const cloud = computeCloudRadiativeEffect({ lowCloudPct, highCirrusPct });

  // Physical state indicators for Mode 3A visual scene
  const iceExtentPct = clamp(Math.round(88 - equilibriumDeltaTC * 14.5), 14, 96);
  const vaporDensityPct = clamp(Math.round(28 + equilibriumDeltaTC * 14.0), 15, 100);
  const permafrostThawPct = equilibriumDeltaTC > 1.0
    ? clamp(Math.round((equilibriumDeltaTC - 1.0) * 26.0), 0, 100)
    : 0;
  const planckEmissionScale = round2(Math.pow(1 + equilibriumDeltaTC / 288.15, 4));

  const breakdown = [
    { key: 'planck', labelTh: 'การแผ่รังสีพลังค์ (ต้านหลัก)', lambda: round2(lambdaPlanck), sign: 'negative', enabled: enablePlanck },
    { key: 'lowCloud', labelTh: 'เมฆระดับต่ำ (สะท้อนแสงสั้น)', lambda: round2(lambdaLowCloud), sign: 'negative', enabled: true },
    { key: 'waterVapor', labelTh: 'ไอน้ำในบรรยากาศ (เสริม)', lambda: round2(lambdaWaterVapor), sign: 'positive', enabled: enableWaterVapor },
    { key: 'iceAlbedo', labelTh: 'น้ำแข็ง–อัลบีโด (เสริม)', lambda: round2(lambdaIceAlbedo), sign: 'positive', enabled: enableIceAlbedo },
    { key: 'highCirrus', labelTh: 'เมฆระดับสูงเซอร์รัส (กักคลื่นยาว)', lambda: round2(lambdaHighCirrus), sign: 'positive', enabled: true },
    { key: 'permafrost', labelTh: 'เพอร์มาฟรอสต์คาย CH₄', lambda: round2(lambdaPermafrost), sign: 'positive', enabled: enablePermafrost }
  ];

  return {
    baseForcingWm2: round2(baseForcingWm2),
    enablePlanck,
    enableIceAlbedo,
    enableWaterVapor,
    enablePermafrost,
    lambdaPlanck: round2(lambdaPlanck),
    lambdaIceAlbedo: round2(lambdaIceAlbedo),
    lambdaWaterVapor: round2(lambdaWaterVapor),
    lambdaPermafrost: round2(lambdaPermafrost),
    lambdaLowCloud: round2(lambdaLowCloud),
    lambdaHighCirrus: round2(lambdaHighCirrus),
    netLambda: round2(netLambda),
    noFeedbackDeltaTC: round2(noFeedbackDeltaTC),
    equilibriumDeltaTC: round2(equilibriumDeltaTC),
    gainFactor: round2(gainFactor),
    iceExtentPct,
    vaporDensityPct,
    permafrostThawPct,
    planckEmissionScale,
    cloud,
    breakdown
  };
}
