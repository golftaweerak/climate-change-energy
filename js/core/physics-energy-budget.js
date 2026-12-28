/**
 * Pure Physics Module — Mode 1: Earth Energy Budget (100-unit) & Radiative Forcing
 * Zero DOM / Canvas imports. Safe for Node.js unit tests.
 */

export const SOLAR_CONSTANT_WM2 = 1361;
export const INCOMING_AVG_WM2 = SOLAR_CONSTANT_WM2 / 4; // 340.25 W/m²
export const STEFAN_BOLTZMANN = 5.670374419e-8; // W/(m²·K⁴)

export const BASELINE_PARAMS = {
  co2Ppm: 280,
  ch4Ppb: 720,
  n2oPpb: 270,
  cloudCoverPct: 50,
  surfaceAlbedo: 0.0727,
  aerosolPct: 15,
  waterVaporPct: 100,
  ghgEnabled: true
};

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
 * Computes the 100-unit IPST Ch. 9 Earth energy budget, radiative forcing ΔF,
 * radiative imbalance ΔN (W/m²), and effective/surface equilibrium temperatures.
 */
export function computeEnergyBudget(raw = {}) {
  const co2Ppm = clamp(Number(raw.co2Ppm ?? BASELINE_PARAMS.co2Ppm), 200, 1000);
  const ch4Ppb = clamp(Number(raw.ch4Ppb ?? BASELINE_PARAMS.ch4Ppb), 400, 3200);
  const n2oPpb = clamp(Number(raw.n2oPpb ?? BASELINE_PARAMS.n2oPpb), 200, 500);
  const cloudCoverPct = clamp(Number(raw.cloudCoverPct ?? BASELINE_PARAMS.cloudCoverPct), 0, 100);
  const surfaceAlbedo = clamp(Number(raw.surfaceAlbedo ?? BASELINE_PARAMS.surfaceAlbedo), 0.05, 0.85);
  const aerosolPct = clamp(Number(raw.aerosolPct ?? BASELINE_PARAMS.aerosolPct), 0, 100);
  const waterVaporPct = clamp(Number(raw.waterVaporPct ?? BASELINE_PARAMS.waterVaporPct), 0, 200);
  const ghgEnabled = raw.ghgEnabled !== false;

  // 1. Shortwave (SW) 100-unit partitioning (exact baseline = 6 + 20 + 4 = 30 reflected, 19 + 51 = 70 absorbed)
  const incoming = 100;
  const aerosolExtraReflect = clamp((aerosolPct - 15) * 0.05, -1.0, 5.0);
  const reflectedAir = clamp(6.0 + aerosolExtraReflect, 2, 16);
  const reflectedCloudBase = 20 * (cloudCoverPct / 50);

  const reflectedCloud = clamp(reflectedCloudBase, 0, 44);
  const availableAfterAtmoReflect = Math.max(0, incoming - reflectedAir - reflectedCloud);

  // Scale absorbedAtmo around 19 (clouds & water vapor absorb SW; keep SW albedo isolated when toggling ε = 0)
  const atmoAbsRatio = clamp((19 / 74) * (0.75 + 0.25 * (cloudCoverPct / 50)) * (0.85 + 0.15 * (waterVaporPct / 100)), 0.02, 0.45);
  const absorbedAtmoRaw = availableAfterAtmoReflect * atmoAbsRatio;

  // Direct physical surface albedo: SW_ref,surf = surfaceAlbedo * SW_down,surf
  // At baseline (surfaceAlbedo = 0.073, reachSurface = 55), reflectedSurface ≈ 4.0 and absorbedSurface ≈ 51.0
  const reachSurface = Math.max(0, availableAfterAtmoReflect - absorbedAtmoRaw);
  const reflectedSurface = clamp(reachSurface * surfaceAlbedo, 0, reachSurface);
  const absorbedSurface = reachSurface - reflectedSurface;

  const reflectedTotal = reflectedAir + reflectedCloud + reflectedSurface;
  const absorbedAtmo = absorbedAtmoRaw;
  const absorbedTotal = absorbedAtmo + absorbedSurface;
  const planetaryAlbedo = reflectedTotal / 100;

  // 2. Radiative forcing ΔF (logarithmic/sqrt scaling vs pre-industrial baseline)
  // Avoid double-counting aerosol: reflectedAir already reduces absorbedWm2 (and planetaryAlbedo).
  const dF_co2 = ghgEnabled ? 5.35 * Math.log(co2Ppm / 280) : 0;
  const dF_ch4 = ghgEnabled ? 0.036 * (Math.sqrt(ch4Ppb) - Math.sqrt(720)) : 0;
  const dF_n2o = ghgEnabled ? 0.12 * (Math.sqrt(n2oPpb) - Math.sqrt(270)) : 0;
  const dF_waterVapor = ghgEnabled ? 0.018 * (waterVaporPct - 100) : 0;
  const dF_aerosol = -(aerosolExtraReflect / 100) * INCOMING_AVG_WM2; // Diagnostic only (already in swAbsWm2)
  const baseSurfaceAlbedo = 0.0727;
  const dF_albedo = -INCOMING_AVG_WM2 * (planetaryAlbedo - (0.30 + (baseSurfaceAlbedo * 55 - 4) / 100));
  const dF_ghg = dF_co2 + dF_ch4 + dF_n2o + dF_waterVapor;
  const dF_total = dF_ghg + dF_albedo;

  // 3. Radiative equilibrium temperatures (Effective Te vs Surface Ts with GHG emissivity ε)
  const absorbedWm2 = INCOMING_AVG_WM2 * (1 - planetaryAlbedo);
  const teK = Math.pow(Math.max(100, absorbedWm2) / STEFAN_BOLTZMANN, 0.25);
  const teC = teK - 273.15;

  // Standard single-layer greenhouse model: Ts = Te / (1 - ε/2)^(1/4)
  // Baseline (ε = 0.779) gives Te ≈ 255 K (-18 °C) & Ts ≈ 288 K (+15 °C)
  const ghgForcingOnly = dF_ghg;
  const baseEps = 0.779;
  const emissivity = ghgEnabled ? clamp(baseEps + ghgForcingOnly * 0.016, 0.0, 0.96) : 0;
  const tsK = teK / Math.pow(Math.max(0.1, 1 - emissivity / 2), 0.25);
  const tsC = tsK - 273.15;
  const greenhouseWarmingC = tsC - teC;

  // 4. Longwave (LW) 100-unit budget flows — closed surface & atmosphere energy balance
  // Baseline: Surface IN (51 SW + 95 back) = 146 | Surface OUT (6 window + 110 atmo LW + 30 sensible/latent) = 146
  // Atmosphere IN (19 SW + 110 LW + 30 sensible/latent) = 159 | Atmosphere OUT (64 space + 95 back) = 159
  const directWindowUnits = ghgEnabled ? clamp(6 * (1 - (emissivity - baseEps) * 0.55), 1.5, 16) : absorbedSurface;
  const surfaceEmittedLW = ghgEnabled
    ? clamp(116 * Math.pow(tsK / 288.15, 4), 10, 260)
    : absorbedSurface;
  const backRadiationUnits = ghgEnabled
    ? clamp(95 * (emissivity / baseEps) * Math.pow(tsK / 288.15, 4), 0, 240)
    : 0;
  const surfaceLwToAtmo = ghgEnabled ? Math.max(0, surfaceEmittedLW - directWindowUnits) : 0;
  const convectionLatentUnits = ghgEnabled ? Math.max(0, absorbedSurface + backRadiationUnits - surfaceEmittedLW) : 0;

  // Radiative imbalance ΔN at Top-of-Atmosphere (W/m²): positive = Earth warming
  // At exact baseline: ΔN = 0.00 (no aerosol double-count)
  const imbalanceWm2 = ghgEnabled ? dF_total : 0;
  const outgoingUnits = clamp(absorbedTotal - (imbalanceWm2 / INCOMING_AVG_WM2) * 100, 10, 130);

  return {
    incoming,
    reflectedAir: round1(reflectedAir),
    reflectedCloud: round1(reflectedCloud),
    reflectedSurface: round1(reflectedSurface),
    reflectedTotal: round1(reflectedTotal),
    absorbedAtmo: round1(absorbedAtmo),
    absorbedSurface: round1(absorbedSurface),
    absorbedTotal: round1(absorbedTotal),
    planetaryAlbedo: round2(planetaryAlbedo),
    outgoingLW: round1(outgoingUnits),
    directWindow: round1(directWindowUnits),
    surfaceEmittedLW: round1(surfaceEmittedLW),
    surfaceLwToAtmo: round1(surfaceLwToAtmo),
    backRadiation: round1(backRadiationUnits),
    convectionLatent: round1(convectionLatentUnits),
    sensibleLatentHeat: round1(convectionLatentUnits),
    dF_co2: round2(dF_co2),
    dF_ch4: round2(dF_ch4),
    dF_n2o: round2(dF_n2o),
    dF_waterVapor: round2(dF_waterVapor),
    dF_aerosol: round2(dF_aerosol),
    dF_albedo: round2(dF_albedo),
    dF_total: round2(dF_total),
    imbalanceWm2: round2(imbalanceWm2),
    emissivity: round2(emissivity),
    teK: round1(teK),
    teC: round1(teC),
    tsK: round1(tsK),
    tsC: round1(tsC),
    greenhouseWarmingC: round1(greenhouseWarmingC),
    ghgEnabled
  };
}

/**
 * Pure-geometry Sankey layout anchors for Mode 1A.
 * Guarantees exact zero-gap contact joints (< 0.01 px) between all radiation beams and surfaces.
 */
export function computeEnergySankeyLayout(stageRect, budget) {
  const { x, y, w, h } = stageRect;
  const padX = Math.max(20, Math.min(48, w * 0.05));
  const topY = y + Math.max(28, h * 0.11);
  const spaceY = topY;
  const atmoTopY = y + h * 0.25;
  const cloudMidY = y + h * 0.44;
  const groundY = y + h * 0.80;
  const floorBottomY = y + h * 0.92;

  const leftX = x + padX;
  const rightX = x + w - padX;
  const innerW = Math.max(220, rightX - leftX);

  const sun = { x: leftX + innerW * 0.12, y: topY + 6, r: Math.max(18, Math.min(30, h * 0.055)) };
  const incomingStart = { x: sun.x + innerW * 0.03, y: atmoTopY };
  const airReflectNode = { x: leftX + innerW * 0.20, y: atmoTopY + (cloudMidY - atmoTopY) * 0.35 };
  const cloudBox = {
    x: leftX + innerW * 0.28,
    y: cloudMidY - Math.max(14, h * 0.035),
    w: Math.max(66, Math.min(130, innerW * 0.17)),
    h: Math.max(28, Math.min(50, h * 0.095))
  };
  const cloudTopCenter = { x: cloudBox.x + cloudBox.w * 0.48, y: cloudBox.y };
  const atmoAbsNode = { x: leftX + innerW * 0.49, y: atmoTopY + (groundY - atmoTopY) * 0.40 };
  const surfaceHitSW = { x: leftX + innerW * 0.41, y: groundY };
  const surfaceReflectSW = { x: leftX + innerW * 0.52, y: groundY };
  const surfaceHeatOut = { x: leftX + innerW * 0.56, y: groundY };
  const surfaceEmitLW = { x: leftX + innerW * 0.67, y: groundY };
  const ghgLayerNode = { x: leftX + innerW * 0.72, y: atmoTopY + (groundY - atmoTopY) * 0.42 };
  const heatLayerNode = { x: leftX + innerW * 0.58, y: atmoTopY + (groundY - atmoTopY) * 0.48 };
  const backRadHit = { x: leftX + innerW * 0.80, y: groundY };
  const outgoingWindowEnd = { x: leftX + innerW * 0.61, y: atmoTopY };
  const outgoingAtmoEnd = { x: leftX + innerW * 0.85, y: atmoTopY };

  const swIncomingScale = (units) => Math.max(2, (units / 100) * Math.max(22, Math.min(46, innerW * 0.06)));
  const lwToAtmo = budget.surfaceLwToAtmo ?? Math.max(0, (budget.surfaceEmittedLW || 0) - (budget.directWindow || 0));
  const heatFlux = budget.sensibleLatentHeat ?? budget.convectionLatent ?? 0;

  const beams = [
    { id: 'sw_in', from: { x: incomingStart.x, y: spaceY }, to: { x: incomingStart.x, y: atmoTopY }, units: budget.incoming, width: swIncomingScale(budget.incoming) },
    { id: 'sw_ref_air', from: airReflectNode, to: { x: airReflectNode.x - innerW * 0.06, y: spaceY }, units: budget.reflectedAir, width: swIncomingScale(budget.reflectedAir) },
    { id: 'sw_ref_cloud', from: cloudTopCenter, to: { x: cloudTopCenter.x + innerW * 0.03, y: spaceY }, units: budget.reflectedCloud, width: swIncomingScale(budget.reflectedCloud) },
    { id: 'sw_abs_atmo', from: { x: atmoAbsNode.x - innerW * 0.04, y: atmoTopY }, to: atmoAbsNode, units: budget.absorbedAtmo, width: swIncomingScale(budget.absorbedAtmo) },
    { id: 'sw_abs_surface', from: { x: surfaceHitSW.x - innerW * 0.05, y: cloudBox.y + cloudBox.h }, to: surfaceHitSW, units: budget.absorbedSurface, width: swIncomingScale(budget.absorbedSurface) },
    { id: 'sw_ref_surface', from: surfaceReflectSW, to: { x: surfaceReflectSW.x + innerW * 0.03, y: spaceY }, units: budget.reflectedSurface, width: swIncomingScale(budget.reflectedSurface) },
    { id: 'heat_sensible_latent', from: surfaceHeatOut, to: heatLayerNode, units: heatFlux, width: budget.ghgEnabled ? swIncomingScale(Math.min(60, heatFlux)) : 0 },
    { id: 'lw_window', from: { x: outgoingWindowEnd.x, y: groundY }, to: outgoingWindowEnd, units: budget.directWindow, width: swIncomingScale(budget.directWindow) },
    { id: 'lw_surface_to_atmo', from: surfaceEmitLW, to: ghgLayerNode, units: lwToAtmo, width: swIncomingScale(Math.min(115, lwToAtmo)) },
    { id: 'lw_atmo_to_space', from: ghgLayerNode, to: outgoingAtmoEnd, units: Math.max(0, budget.outgoingLW - budget.directWindow), width: swIncomingScale(Math.max(4, budget.outgoingLW - budget.directWindow)) },
    { id: 'lw_back_rad', from: ghgLayerNode, to: backRadHit, units: budget.backRadiation, width: budget.ghgEnabled ? swIncomingScale(Math.min(95, budget.backRadiation)) : 0 }
  ];

  return {
    leftX,
    rightX,
    innerW,
    spaceY,
    atmoTopY,
    cloudMidY,
    groundY,
    floorBottomY,
    sun,
    incomingStart,
    airReflectNode,
    cloudBox,
    cloudTopCenter,
    atmoAbsNode,
    surfaceHitSW,
    surfaceReflectSW,
    surfaceHeatOut,
    heatLayerNode,
    surfaceEmitLW,
    ghgLayerNode,
    backRadHit,
    outgoingWindowEnd,
    outgoingAtmoEnd,
    beams
  };
}
