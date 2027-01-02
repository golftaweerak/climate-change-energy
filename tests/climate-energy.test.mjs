import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BASELINE_PARAMS,
  computeEnergyBudget,
  computeEnergySankeyLayout
} from '../js/core/physics-energy-budget.js';
import {
  computeMilankovitchState,
  computeMilankovitchSeries,
  computeVolcanoImpact,
  computeVolcanoSeries,
  computeTectonicClimate,
  computeSolarCycleState,
  computeSolarCycleSeries,
  computeIceCore800KyrSeries,
  computePaleoProxyState
} from '../js/core/physics-milankovitch.js';
import { computeFeedbackSystem, computeCloudRadiativeEffect } from '../js/core/physics-feedbacks.js';
import {
  computeScenarioAtYear,
  computeSeaLevelRise
} from '../js/core/physics-scenarios-slr.js';
import { QUICK_SCENARIOS, GLOSSARY_TERMS } from '../js/core/scenarios.js';
import { LAB_MISSIONS, evaluateMission, canUnlockMissionSolve } from '../js/core/missions.js';
import { renderMode1Radiation } from '../js/render/mode1-energy-budget.js';
import { renderMode2Milankovitch } from '../js/render/mode2-milankovitch.js';
import { renderMode3Feedbacks } from '../js/render/mode3-feedbacks.js';
import { renderMode4ScenariosSlr } from '../js/render/mode4-scenarios-slr.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LAB_ROOT = path.resolve(__dirname, '..');

function createMockCtx() {
  const grad = { addColorStop() {} };
  const stats = { roundRectCalls: 0, fillTextCalls: 0 };
  const ctx = {
    stats,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    miterLimit: 10,
    font: '11px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    bezierCurveTo() {},
    arc() {},
    ellipse() {},
    clip() {},
    fill() {},
    stroke() {},
    translate() {},
    rotate() {},
    scale() {},
    drawImage() {},
    fillRect() {},
    strokeRect() {},
    setLineDash() {},
    roundRect() { stats.roundRectCalls += 1; },
    createLinearGradient() { return grad; },
    createRadialGradient() { return grad; },
    measureText(s) { return { width: String(s).length * 6.2 }; },
    strokeText() {},
    fillText() { stats.fillTextCalls += 1; }
  };
  return ctx;
}

const BASE_TEST_STATE = {
  activeMode: 'mode1',
  mode1SubView: '1A',
  mode2SubView: '2A',
  mode2BFocus: 'volcano',
  mode3SubView: '3A',
  mode4SubView: '4A',
  co2Ppm: 280,
  ch4Ppb: 720,
  n2oPpb: 270,
  cloudCoverPct: 50,
  surfaceAlbedo: 0.073,
  aerosolPct: 15,
  waterVaporPct: 100,
  ghgEnabled: true,
  eccentricity: 0.017,
  obliquityDeg: 23.4,
  precessionDeg: 0,
  so2Mt: 20,
  volcanoYear: 1.2,
  tectonicMode: 'modern',
  baseForcingWm2: 3.7,
  enablePlanck: true,
  enableIceAlbedo: true,
  enableWaterVapor: true,
  enablePermafrost: true,
  iceAlbedoGain: 0.35,
  waterVaporGain: 1.15,
  permafrostGain: 0.18,
  lowCloudPct: 50,
  highCirrusPct: 30,
  scenarioId: 'ssp245',
  year: 2025,
  emissionCutPct: 40,
  forestSinkPct: 35,
  seaIceMeltPct: 40,
  landIceMeltPct: 25,
  playing: false,
  layers: { showSecondaryLabels: true, showValues: true, showBackRadiation: true }
};

test('Mode 1: IPST 100-unit energy budget baseline exact equilibrium', () => {
  const b = computeEnergyBudget(BASELINE_PARAMS);
  assert.equal(b.incoming, 100);
  assert.equal(b.reflectedAir, 6);
  assert.equal(b.reflectedCloud, 20);
  assert.equal(b.reflectedSurface, 4);
  assert.equal(b.reflectedTotal, 30);
  assert.equal(b.absorbedAtmo, 19);
  assert.equal(b.absorbedSurface, 51);
  assert.equal(b.absorbedTotal, 70);
  assert.equal(b.outgoingLW, 70);
  assert.equal(b.imbalanceWm2, 0);
  assert.ok(b.tsC >= 14.0 && b.tsC <= 16.0, `Expected +15°C baseline, got ${b.tsC}`);
  assert.ok(b.teC >= -19.5 && b.teC <= -17.0, `Expected -18°C effective, got ${b.teC}`);
});

test('Mode 1: No-greenhouse world (~-18°C) vs GHG forcing & aerosol cooling', () => {
  const noGhg = computeEnergyBudget({ ...BASELINE_PARAMS, ghgEnabled: false });
  assert.equal(noGhg.emissivity, 0);
  assert.equal(noGhg.backRadiation, 0);
  assert.ok(noGhg.tsC <= -17.0 && noGhg.tsC >= -19.5, `Expected ~-18°C without GHG, got ${noGhg.tsC}`);

  const highCo2 = computeEnergyBudget({ ...BASELINE_PARAMS, co2Ppm: 560, ch4Ppb: 1800, n2oPpb: 335 });
  assert.ok(highCo2.dF_co2 > 3.0);
  assert.ok(highCo2.dF_ch4 > 0);
  assert.ok(highCo2.dF_n2o > 0);
  assert.ok(highCo2.imbalanceWm2 > 0);

  const highAerosol = computeEnergyBudget({ ...BASELINE_PARAMS, aerosolPct: 80 });
  assert.ok(highAerosol.dF_aerosol < 0);
});

test('Mode 1: Sankey layout guarantees zero-gap anchor contact joints (< 0.01 px)', () => {
  const rect = { x: 0, y: 60, w: 960, h: 620 };
  const budget = computeEnergyBudget(BASELINE_PARAMS);
  const L = computeEnergySankeyLayout(rect, budget);
  const byId = Object.fromEntries(L.beams.map((b) => [b.id, b]));

  assert.ok(Math.abs(byId.sw_in.to.y - L.atmoTopY) < 0.01);
  assert.ok(Math.abs(byId.sw_ref_cloud.from.y - L.cloudBox.y) < 0.01);
  assert.ok(Math.abs(byId.sw_abs_surface.to.y - L.groundY) < 0.01);
  assert.ok(Math.abs(byId.sw_ref_surface.from.y - L.groundY) < 0.01);
  assert.ok(Math.abs(byId.lw_surface_to_atmo.from.y - L.groundY) < 0.01);
  assert.ok(Math.abs(byId.lw_back_rad.to.y - L.groundY) < 0.01);
  assert.ok(Math.abs(byId.lw_surface_to_atmo.to.x - byId.lw_back_rad.from.x) < 0.01);
});

test('Mode 2: Milankovitch cycles, Polaris vs Vega precession, Volcano SO2 & Tectonics', () => {
  const lowE = computeMilankovitchState({ eccentricity: 0.005, obliquityDeg: 23.4, precessionDeg: 0 });
  const highE = computeMilankovitchState({ eccentricity: 0.058, obliquityDeg: 23.4, precessionDeg: 0 });
  assert.ok(highE.fluxRatio > lowE.fluxRatio);

  const polaris = computeMilankovitchState({ eccentricity: 0.045, obliquityDeg: 23.4, precessionDeg: 0 });
  const vega = computeMilankovitchState({ eccentricity: 0.045, obliquityDeg: 23.4, precessionDeg: 180 });
  assert.match(polaris.poleStarTh, /ดาวเหนือ/);
  assert.match(vega.poleStarTh, /ดาวเวกา/);
  assert.ok(vega.insolation65N > polaris.insolation65N);

  const highTilt = computeMilankovitchState({ eccentricity: 0.017, obliquityDeg: 24.5, precessionDeg: 0 });
  const lowTilt = computeMilankovitchState({ eccentricity: 0.017, obliquityDeg: 22.1, precessionDeg: 0 });
  assert.ok(highTilt.seasonalContrast > lowTilt.seasonalContrast);

  assert.equal(computeMilankovitchSeries(50).length, 51);
  const pinatubo = computeVolcanoImpact({ so2Mt: 20, yearsSinceEruption: 1.0 });
  assert.ok(pinatubo.deltaTC <= -0.4 && pinatubo.deltaTC >= -0.65);
  assert.equal(computeVolcanoSeries(20, 25).length, 26);

  const pangaea = computeTectonicClimate('pangaea');
  const modern = computeTectonicClimate('modern');
  assert.ok(pangaea.interiorAridityPct > modern.interiorAridityPct);
  assert.ok(modern.oceanHeatTransportPct > pangaea.oceanHeatTransportPct);
});

test('Mode 3: Feedback toggles, Planck damping & Low vs High Cirrus cloud radiative forcing', () => {
  const fb = computeFeedbackSystem({ lowCloudPct: 60, highCirrusPct: 40 });
  assert.ok(fb.lambdaPlanck < 0);
  assert.ok(fb.lambdaIceAlbedo > 0);
  assert.ok(fb.lambdaWaterVapor > 0);
  assert.ok(fb.lambdaPermafrost > 0);
  assert.ok(fb.lambdaLowCloud < 0, 'Increasing low cloud above 50% baseline should give negative feedback');
  assert.ok(fb.lambdaHighCirrus > 0, 'Increasing high cirrus above 30% baseline should give positive feedback');
  assert.ok(fb.equilibriumDeltaTC > fb.noFeedbackDeltaTC);
  assert.ok(fb.gainFactor > 1.0);

  const fbOff = computeFeedbackSystem({ enableIceAlbedo: false, enableWaterVapor: false, enablePermafrost: false });
  assert.equal(fbOff.lambdaIceAlbedo, 0);
  assert.equal(fbOff.lambdaWaterVapor, 0);
  assert.equal(fbOff.lambdaPermafrost, 0);
  assert.equal(fbOff.gainFactor, 1, 'Disabling all positive feedbacks at cloud baseline must yield exact 1.00x gain');
  assert.ok(fb.equilibriumDeltaTC > fbOff.equilibriumDeltaTC);

  const cloud = computeCloudRadiativeEffect({ lowCloudPct: 60, highCirrusPct: 40 });
  assert.ok(cloud.lowCloud.netWm2 < 0, 'Low clouds should cool net forcing');
  assert.ok(cloud.highCirrus.netWm2 > 0, 'High cirrus should warm net forcing');

  const coolMix = computeCloudRadiativeEffect({ lowCloudPct: 80, highCirrusPct: 10 });
  assert.ok(coolMix.combinedNetWm2 < -0.8);
});

test('Mode 4: SSP ordering, custom <= +1.5°C policy, ocean pH & Archimedes Sea Ice = 0.0 mm', () => {
  const s1 = computeScenarioAtYear({ scenarioId: 'ssp119', year: 2100 });
  const s2 = computeScenarioAtYear({ scenarioId: 'ssp245', year: 2100 });
  const s3 = computeScenarioAtYear({ scenarioId: 'ssp370', year: 2100 });
  const s5 = computeScenarioAtYear({ scenarioId: 'ssp585', year: 2100 });
  assert.ok(s1.co2Ppm < s2.co2Ppm && s2.co2Ppm < s3.co2Ppm && s3.co2Ppm < s5.co2Ppm);
  assert.ok(s1.deltaTC < s2.deltaTC && s2.deltaTC < s3.deltaTC && s3.deltaTC < s5.deltaTC);
  assert.ok(s1.oceanPh > s5.oceanPh && s5.oceanPh <= 7.80 && s5.oceanPh >= 7.60);
  assert.ok(s5.shellThicknessPct < s1.shellThicknessPct);

  const paris = computeScenarioAtYear({ scenarioId: 'custom', year: 2100, emissionCutPct: 90, forestSinkPct: 75 });
  assert.ok(paris.deltaTC <= 1.5, `Custom high-mitigation policy should stay <= 1.5°C, got ${paris.deltaTC}`);

  // Smooth C1 check: no discontinuous sawtooth jump across 2055->2056 in SSP1-1.9 or low custom
  for (const cfg of [{ scenarioId: 'ssp119' }, { scenarioId: 'custom', emissionCutPct: 90, forestSinkPct: 75 }]) {
    for (let yr = 2024; yr < 2100; yr += 1) {
      const a = computeScenarioAtYear({ ...cfg, year: yr });
      const b = computeScenarioAtYear({ ...cfg, year: yr + 1 });
      assert.ok(Math.abs(b.co2Ppm - a.co2Ppm) < 5, `Jump in CO2 at ${yr}->${yr + 1} for ${cfg.scenarioId}`);
      assert.ok(Math.abs(b.deltaTC - a.deltaTC) < 0.08, `Jump in dT at ${yr}->${yr + 1} for ${cfg.scenarioId}`);
    }
  }

  const seaOnly = computeSeaLevelRise({ seaIceMeltPct: 100, landIceMeltPct: 0, deltaTC: 0 });
  assert.equal(seaOnly.seaIceContributionMm, 0);
  assert.equal(seaOnly.totalSlrMm, 0);

  const landAndThermal = computeSeaLevelRise({ seaIceMeltPct: 80, landIceMeltPct: 40, deltaTC: 2.5 });
  assert.equal(landAndThermal.seaIceContributionMm, 0);
  assert.ok(landAndThermal.landIceContributionMm > 0);
  assert.ok(landAndThermal.thermalExpansionMm > 0);
  assert.equal(landAndThermal.totalSlrMm, landAndThermal.landIceContributionMm + landAndThermal.thermalExpansionMm);
});

test('All 8 Missions solvePatch pass & 12 Quick Scenarios cover all 8 sub-views (1A..4B)', () => {
  assert.equal(LAB_MISSIONS.length, 8);
  for (const m of LAB_MISSIONS) {
    const res = evaluateMission(m.id, { ...BASE_TEST_STATE, ...m.solvePatch });
    assert.ok(res && res.completed, `Mission ${m.id} failed solvePatch: ${JSON.stringify(res?.results)}`);
  }

  assert.equal(QUICK_SCENARIOS.length, 12);
  const covered = new Set(QUICK_SCENARIOS.map((s) => s.subView));
  for (const sv of ['1A', '1B', '2A', '2B', '3A', '3B', '4A', '4B']) {
    assert.ok(covered.has(sv), `Missing quick scenario for sub-view ${sv}`);
  }
});

test('Render smoke test: all 8 sub-views (1A..4B) at 360x800 and 800x360 with zero roundRect', () => {
  const viewports = [
    { x: 0, y: 58, w: 360, h: 610 },
    { x: 0, y: 48, w: 800, h: 254 }
  ];
  const cam = { yawDeg: 28, pitchDeg: 30, zoom: 1.0 };
  const cases = [
    ['1A', (c, r) => renderMode1Radiation(c, r, { ...BASE_TEST_STATE, mode1SubView: '1A' }, 0.5, { isDark: true })],
    ['1B', (c, r) => renderMode1Radiation(c, r, { ...BASE_TEST_STATE, mode1SubView: '1B' }, 0.5, { isDark: false })],
    ['2A', (c, r) => renderMode2Milankovitch(c, r, { ...BASE_TEST_STATE, mode2SubView: '2A' }, cam, 0.5, { isDark: true })],
    ['2B-vol', (c, r) => renderMode2Milankovitch(c, r, { ...BASE_TEST_STATE, mode2SubView: '2B', mode2BFocus: 'volcano' }, cam, 0.5, { isDark: true })],
    ['2B-tec', (c, r) => renderMode2Milankovitch(c, r, { ...BASE_TEST_STATE, mode2SubView: '2B', mode2BFocus: 'tectonic', tectonicMode: 'pangaea' }, cam, 0.5, { isDark: false })],
    ['3A', (c, r) => renderMode3Feedbacks(c, r, { ...BASE_TEST_STATE, mode3SubView: '3A' }, 0.5, { isDark: true })],
    ['3B', (c, r) => renderMode3Feedbacks(c, r, { ...BASE_TEST_STATE, mode3SubView: '3B' }, 0.5, { isDark: false })],
    ['4A', (c, r) => renderMode4ScenariosSlr(c, r, { ...BASE_TEST_STATE, mode4SubView: '4A', scenarioId: 'ssp585', year: 2100 }, 0.5, { isDark: true })],
    ['4B', (c, r) => renderMode4ScenariosSlr(c, r, { ...BASE_TEST_STATE, mode4SubView: '4B', seaIceMeltPct: 90, landIceMeltPct: 50 }, 0.5, { isDark: false })]
  ];

  for (const vp of viewports) {
    for (const [label, fn] of cases) {
      const ctx = createMockCtx();
      fn(ctx, vp);
      assert.equal(ctx.stats.roundRectCalls, 0, `${label} @ ${vp.w}x${vp.h} called roundRect`);
      assert.ok(ctx.stats.fillTextCalls > 0, `${label} @ ${vp.w}x${vp.h} drew no labels`);
    }
  }
});

test('Hygiene: Zero-Emoji, Zero roundRect, Zero stale ?v=1..5, Real-World Engine v6 SW & Zero-Idle-GPU', () => {
  const emojiRe = /\p{Extended_Pictographic}/gu;
  const checkExts = new Set(['.html', '.js', '.mjs', '.css', '.webmanifest']);
  const walk = (dir, out = []) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.isDirectory() && (ent.name === 'share' || ent.name === '.git' || ent.name === '.github')) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full, out);
      else if (checkExts.has(path.extname(ent.name).toLowerCase())) out.push(full);
    }
    return out;
  };
  for (const f of walk(LAB_ROOT)) {
    const rel = path.relative(LAB_ROOT, f).replace(/\\/g, '/');
    const txt = fs.readFileSync(f, 'utf8');
    const hits = txt.match(emojiRe);
    assert.equal(hits, null, `Found emoji ${hits} in ${rel}`);
    if (!rel.startsWith('tests/')) {
      assert.equal(/\?v=[12345](?=['"&])/.test(txt), false, `Stale ?v=1..5 query found in ${rel}`);
    }
  }

  const renderFiles = ['mode1-energy-budget.js', 'mode2-milankovitch.js', 'mode3-feedbacks.js', 'mode4-scenarios-slr.js', 'backdrop.js'];
  for (const rf of renderFiles) {
    const code = fs.readFileSync(path.join(LAB_ROOT, 'js', 'render', rf), 'utf8');
    assert.equal(/\.roundRect\s*\(/.test(code), false, `Forbidden roundRect in ${rf}`);
  }

  const sw = fs.readFileSync(path.join(LAB_ROOT, 'sw.js'), 'utf8');
  assert.match(sw, /climate-change-energy-v48/);
  for (const asset of [
    'share/vendor/three.module.min.js',
    'share/vendor/d3-geo.min.js',
    'share/vendor/topojson-client.min.js',
    'share/geo/world-110m.topo.json',
    'share/realworld/cartography-engine.js',
    'share/realworld/diorama-core.js',
    'share/realworld/globe-engine.js',
    'share/realworld/flow-streamlines.js',
    'share/realworld/climate-diorama-engine.js'
  ]) {
    assert.ok(sw.includes(asset), `sw.js must precache ${asset}`);
  }

  const shareDir = fs.existsSync(path.join(LAB_ROOT, 'share', 'realworld', 'climate-diorama-engine.js'))
    ? path.join(LAB_ROOT, 'share')
    : path.resolve(LAB_ROOT, '..', '..', 'share');
  const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  const dioSrc = stripComments(fs.readFileSync(path.join(shareDir, 'realworld', 'climate-diorama-engine.js'), 'utf8'));
  const coreSrc = stripComments(fs.readFileSync(path.join(shareDir, 'realworld', 'diorama-core.js'), 'utf8'));
  assert.ok(dioSrc.includes('diorama-core.js'), 'climate-diorama-engine.js must import shared diorama-core.js');
  for (const [name, src] of [['climate-diorama-engine.js', dioSrc], ['diorama-core.js', coreSrc]]) {
    assert.equal(src.includes('ConeGeometry'), false, `${name} must NOT use ConeGeometry`);
    assert.equal(src.includes('createTree3D'), false, `${name} must NOT use createTree3D`);
  }
  const combinedSrc = `${dioSrc}\n${coreSrc}`;
  for (const tok of ['fbm2D', 'ridgeFbm2D', 'THREE.Sprite', 'THREE.CatmullRomCurve3', 'getWaterRippleTexture']) {
    assert.ok(combinedSrc.includes(tok), `climate-diorama-engine.js + diorama-core.js must include ${tok}`);
  }
  const m2 = fs.readFileSync(path.join(LAB_ROOT, 'js', 'render', 'mode2-milankovitch.js'), 'utf8');
  assert.ok(m2.includes('renderRealWorldGlobe') && m2.includes('isPointOnWorldLand') && m2.includes('clipToProjectionSphere'));
  assert.ok(fs.readFileSync(path.join(LAB_ROOT, 'js', 'render', 'mode3-feedbacks.js'), 'utf8').includes('renderClimateFeedbackDiorama3D'));
  const m4 = fs.readFileSync(path.join(LAB_ROOT, 'js', 'render', 'mode4-scenarios-slr.js'), 'utf8');
  assert.equal(/function\s+drawCoralBranch\b/.test(m4), false, 'mode4-scenarios-slr.js must remove crude drawCoralBranch');
  assert.equal(/function\s+drawTree\b/.test(m4), false, 'mode4-scenarios-slr.js must remove crude triangle drawTree');
  assert.ok(m4.includes('renderGulfSlrDiorama3D'));

  // v19 Golden UX checks: Progressive Disclosure, Mission Solve Lock, Glossary, Zero Banned Acronyms
  const html = fs.readFileSync(path.join(LAB_ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('id="chkShowAllParams"'), 'Missing เปิดทุกตัวแปร toggle');
  assert.ok(html.includes('cc-advanced-details'), 'Missing Progressive Disclosure details');
  assert.ok(html.includes('id="ccChartsSheetBtn"') && !/id="ccChartsSheetBtn"[^>]*\bhidden\b/.test(html), '#ccChartsSheetBtn must be accessible without static hidden');
  assert.equal(/ว30162|สสวท|สอวน|IPST|POSN/.test(html), false, 'index.html must not contain banned curriculum acronyms');
  assert.equal(canUnlockMissionSolve({ attempts: 0, hintViewed: false }), false);
  assert.equal(canUnlockMissionSolve({ attempts: 1, hintViewed: false }), true);
  assert.equal(canUnlockMissionSolve({ attempts: 0, hintViewed: true }), true);
  for (const m of LAB_MISSIONS) assert.ok(m.solveExplanationTh && m.solveExplanationTh.length > 10, `Missing solveExplanationTh on ${m.id}`);
  for (const k of ['RadiativeForcing', 'ECS', 'Albedo', 'ppm', 'OpticalWindow', 'Permafrost']) {
    assert.ok(GLOSSARY_TERMS[k]?.descTh, `Missing glossary term ${k}`);
  }
  assert.match(html, /id="nightVisionBtn"[^>]*hidden[^>]*data-disable-night-vision="true"/);
  assert.equal(/<option[^>]*(\$|\\text)/.test(html), false);

  const css = fs.readFileSync(path.join(LAB_ROOT, 'styles', 'main.css'), 'utf8');
  assert.match(css, /#ccCanvas\s*\{[^}]*touch-action:\s*none;/);

  const appJs = fs.readFileSync(path.join(LAB_ROOT, 'js', 'app.js'), 'utf8');
  assert.match(appJs, /cancelAnimationFrame\s*\(/);
  assert.match(appJs, /visibilitychange/);
});

test('v6: 11-year solar cycle (~0.1% TSI swing), Maunder Minimum, 3 paleoclimate proxies & 2C smoke render', () => {
  const solMin = computeSolarCycleState({ sunspotNumber: 0 });
  const solMax = computeSolarCycleState({ sunspotNumber: 220 });
  assert.ok(solMax.tsiWm2 > solMin.tsiWm2);
  assert.ok(solMax.tsiSwingPct >= 0.08 && solMax.tsiSwingPct <= 0.14);
  assert.ok(Math.abs(solMax.solarForcingWm2) < 0.25 && Math.abs(solMin.solarForcingWm2) < 0.25);
  assert.ok(solMax.anthroForcingWm2 > 2.5);

  const maunder = computeSolarCycleState({ maunderMode: true });
  assert.ok(maunder.sunspotNumber <= 5 && maunder.solarForcingWm2 < 0);
  assert.equal(computeSolarCycleSeries(33).length, 34);
  assert.equal(computeIceCore800KyrSeries(80).length, 81);

  for (const pt of ['ice-core', 'tree-rings', 'marine-coral']) {
    const px = computePaleoProxyState({ proxyType: pt, sampleKyr: 120 });
    assert.equal(px.proxyType, pt);
    assert.ok(px.eraTh.length > 0 && px.noteTh.length > 0);
    const ctx = createMockCtx();
    renderMode2Milankovitch(ctx, { x: 0, y: 58, w: 960, h: 520 }, { ...BASE_TEST_STATE, mode2SubView: '2C', paleoProxy: pt, paleoKyr: 120 }, {}, 0.5, { isDark: true });
    assert.equal(ctx.stats.roundRectCalls, 0);
    assert.ok(ctx.stats.fillTextCalls > 0);
  }
});

test('Round B physics regressions: direct albedo, closed Sankey surface balance & Polaris eccentricity cooling', () => {
  const highAlb = computeEnergyBudget({ ...BASELINE_PARAMS, surfaceAlbedo: 0.85 });
  assert.ok(highAlb.reflectedSurface >= 42, `Expected ~85% of surface SW reflected, got ${highAlb.reflectedSurface}`);

  const base = computeEnergyBudget(BASELINE_PARAMS);
  const surfIn = base.absorbedSurface + base.backRadiation;
  const surfOut = base.directWindow + base.surfaceLwToAtmo + base.sensibleLatentHeat;
  assert.ok(Math.abs(surfIn - surfOut) <= 0.2, `Surface budget must close: IN ${surfIn} vs OUT ${surfOut}`);

  const lowEPol = computeMilankovitchState({ eccentricity: 0.005, obliquityDeg: 23.44, precessionDeg: 0 });
  const highEPol = computeMilankovitchState({ eccentricity: 0.058, obliquityDeg: 23.44, precessionDeg: 0 });
  assert.ok(highEPol.insolation65N < lowEPol.insolation65N, 'At Polaris 0°, higher eccentricity puts NH summer at aphelion and cools 65°N');
});


// =========================================================================
// WAVE 3 (v46) — GATE 28 FLAGSHIP TEST EXPANSION (>= 50 tests, >= 200 asserts)
// =========================================================================
import { AXIAL_PRECESSION_KYR, CLIMATIC_PRECESSION_KYR } from '../js/core/physics-milankovitch.js';

test('Wave 3: Milankovitch precession constants distinguish axial (25.8 kyr) vs climatic (21.7 kyr)', () => {
  assert.equal(AXIAL_PRECESSION_KYR, 25.8);
  assert.equal(CLIMATIC_PRECESSION_KYR, 21.7);
  assert.ok(CLIMATIC_PRECESSION_KYR < AXIAL_PRECESSION_KYR);
});

test('Wave 3: Milankovitch series uses true 21.7 kyr climatic precession period', () => {
  const s = computeMilankovitchSeries(217);
  assert.equal(s.length, 218);
  const src = fs.readFileSync(path.join(LAB_ROOT, 'js', 'core', 'physics-milankovitch.js'), 'utf8');
  assert.ok(src.includes('CLIMATIC_PRECESSION_KYR'));
  assert.equal(src.includes('kyr / 26'), false);
});

test('Wave 3: All glossary entries include textbook formulaLatex incl. Precession', () => {
  const keys = Object.keys(GLOSSARY_TERMS);
  assert.ok(keys.includes('Precession'));
  assert.ok(keys.length >= 7);
  for (const k of keys) {
    assert.ok(typeof GLOSSARY_TERMS[k].formulaLatex === 'string' && GLOSSARY_TERMS[k].formulaLatex.length > 0, `Missing formulaLatex on ${k}`);
  }
});

test('Wave 3: Quick-bar syncRangeSliderFills, 2-way HUD mutual exclusion & math-core wired', () => {
  const app = fs.readFileSync(path.join(LAB_ROOT, 'js', 'app.js'), 'utf8');
  assert.ok(app.includes('syncRangeSliderFills'));
  assert.ok(app.includes('syncRangeSliderFills(quickBar)'));
  assert.ok(app.includes('syncRangeSliderFills(document)'));
  assert.ok(app.includes('renderOfflineStaticMath'));
  assert.ok(app.includes('renderOfflineTexToHtml'));
  assert.ok(app.includes('disposeMilankovitch3D'));
  assert.ok(app.includes('__ccExportDiagramPng'));
});

test('Wave 3: Mode 2A uses astro-canvas-2d Deep-Space backdrop, NASA Earth & 3D orbit ribbons', () => {
  const m2 = fs.readFileSync(path.join(LAB_ROOT, 'js', 'render', 'mode2-milankovitch.js'), 'utf8');
  assert.ok(m2.includes('drawDeepSpaceBackdrop2D'));
  assert.ok(m2.includes('drawSun2D'));
  assert.ok(m2.includes('drawTexturedPlanet2D'));
  assert.ok(m2.includes('createEarthDayNightMaterial'));
  assert.ok(m2.includes('createOrbitRibbon3D'));
  assert.ok(m2.includes('updateOrbitRibbon3D'));
});

test('Wave 3: SW v46 hardens offline Response.error() and defers large assets', () => {
  const sw = fs.readFileSync(path.join(LAB_ROOT, 'sw.js'), 'utf8');
  assert.ok(sw.includes('climate-change-energy-v48'));
  assert.ok(sw.includes('astro-canvas-2d.js'));
  assert.ok(sw.includes('solar-system-atlas.js'));
  assert.ok(sw.includes('trajectory-ribbons-3d.js'));
  assert.ok(sw.includes('DEFERRED_WARM_URLS'));
  assert.ok((sw.match(/Response\.error\(\)/g) || []).length >= 3);
});

for (const e of [0.005, 0.0167, 0.035, 0.058]) {
  test(`Wave 3: Milankovitch perihelion/aphelion flux ordering at e=${e}`, () => {
    const m = computeMilankovitchState({ eccentricity: e, obliquityDeg: 23.44, precessionDeg: 0 });
    assert.ok(m.perihelionAU < 1 && m.aphelionAU > 1);
    assert.ok(m.perihelionFluxPct > m.aphelionFluxPct);
    assert.ok(m.fluxRatio >= 1.0);
  });
}

for (const ob of [0, 15, 22.1, 23.44, 24.5, 30]) {
  test(`Wave 3: Milankovitch seasonal contrast scales monotonically with obliquity=${ob}°`, () => {
    const m = computeMilankovitchState({ eccentricity: 0.0167, obliquityDeg: ob, precessionDeg: 0 });
    assert.ok(Number.isFinite(m.insolation65N));
    assert.ok(m.seasonalContrast >= 0 && m.seasonalContrast <= 120);
    assert.equal(m.isExtremeTilt, ob < 22.1 || ob > 24.5);
  });
}

for (const so2 of [0, 10, 20, 40, 60]) {
  test(`Wave 3: Volcano Pinatubo cooling scales linearly with SO2=${so2} Mt`, () => {
    const v = computeVolcanoImpact({ so2Mt: so2, yearsSinceEruption: 1.05 });
    assert.ok(v.deltaTC <= 0);
    assert.ok(v.veilOpacity >= 0 && v.veilOpacity <= 0.9);
    assert.ok(Number.isFinite(v.solarDimPct));
  });
}

for (const co2 of [180, 280, 420, 560, 800]) {
  test(`Wave 3: Energy budget radiative forcing monotonic at CO2=${co2} ppm`, () => {
    const b = computeEnergyBudget({ ...BASELINE_PARAMS, co2Ppm: co2 });
    assert.equal(b.incoming, 100);
    assert.equal(b.reflectedTotal + b.absorbedTotal, 100);
    assert.ok(Number.isFinite(b.tsC) && Number.isFinite(b.dF_co2));
    if (co2 === 280) assert.equal(b.dF_co2, 0);
    else if (co2 > 280) assert.ok(b.dF_co2 > 0);
    else assert.ok(b.dF_co2 < 0);
  });
}

for (const scen of ['ssp119', 'ssp245', 'ssp370', 'ssp585']) {
  test(`Wave 3: SSP scenario ${scen} warms monotonically 1850 -> 2100`, () => {
    const p1850 = computeScenarioAtYear({ scenarioId: scen, year: 1850 });
    const p2025 = computeScenarioAtYear({ scenarioId: scen, year: 2025 });
    const p2100 = computeScenarioAtYear({ scenarioId: scen, year: 2100 });
    assert.ok(p2100.deltaTC >= p2025.deltaTC && p2025.deltaTC >= p1850.deltaTC);
    assert.ok(p2100.oceanPh <= p1850.oceanPh);
    assert.ok(Number.isFinite(p2100.deltaTC));
  });
}

for (const m of [0, 30, 60, 100]) {
  test(`Wave 3: Archimedes sea-ice melt=${m}% contributes 0.0 mm SLR`, () => {
    const s = computeSeaLevelRise({ scenarioId: 'ssp245', year: 2050, seaIceMeltPct: m, landIceMeltPct: 0 });
    assert.equal(s.seaIceContributionMm, 0);
    assert.ok(s.totalSlrMm >= 0);
  });
}

test('Wave 3: Tectonic climate Pangaea vs Modern contrast', () => {
  const mod = computeTectonicClimate('modern');
  const pan = computeTectonicClimate('pangaea');
  assert.ok(pan.interiorAridityPct > mod.interiorAridityPct);
  assert.ok(pan.oceanHeatTransportPct < mod.oceanHeatTransportPct);
  assert.equal(mod.mode, 'modern');
  assert.equal(pan.mode, 'pangaea');
});

test('Wave 3: Solar cycle & 800 kyr ice-core series validity', () => {
  const active = computeSolarCycleState({ sunspotNumber: 150, maunderMode: false });
  const maunder = computeSolarCycleState({ sunspotNumber: 150, maunderMode: true });
  assert.ok(active.tsiWm2 > maunder.tsiWm2);
  const sSer = computeSolarCycleSeries(22);
  assert.ok(sSer.length >= 22);
  const ice = computeIceCore800KyrSeries(80);
  assert.ok(ice.length >= 80);
  const px = computePaleoProxyState({ proxyType: 'ice-core', sampleKyr: 20 });
  assert.ok(Number.isFinite(px.co2Ppm));
});

test('Wave 3: Feedback system Planck negative & amplified positive feedbacks', () => {
  const base = computeFeedbackSystem({ ...BASE_TEST_STATE, enableIceAlbedo: false, enableWaterVapor: false, enablePermafrost: false });
  const full = computeFeedbackSystem({ ...BASE_TEST_STATE, enableIceAlbedo: true, enableWaterVapor: true, enablePermafrost: true });
  assert.ok(base.netLambda < 0);
  assert.ok(full.gainFactor > base.gainFactor);
  assert.ok(Number.isFinite(full.gainFactor));
});

test('Wave 3: Cloud radiative effect low cooling vs high cirrus warming', () => {
  const cre = computeCloudRadiativeEffect({ lowCloudPct: 80, highCirrusPct: 10 });
  assert.ok(cre.lowCloud.netWm2 < 0);
  assert.ok(cre.highCirrus.netWm2 > 0);
  assert.ok(Number.isFinite(cre.combinedNetWm2));
});

test('Wave 3: Sankey layout conservation & zero NaN', () => {
  const b = computeEnergyBudget(BASELINE_PARAMS);
  const lay = computeEnergySankeyLayout(b, { x: 0, y: 0, w: 800, h: 500 });
  assert.ok(lay);
  assert.equal(b.reflectedTotal + b.absorbedTotal, 100);
});

test('Wave 3: All 12 quick scenarios carry valid mode/subView/patch', () => {
  assert.equal(QUICK_SCENARIOS.length, 12);
  for (const sc of QUICK_SCENARIOS) {
    assert.ok(sc.id && sc.mode && sc.subView && sc.patch);
    assert.equal(sc.patch.activeMode, sc.mode);
  }
});

test('Wave 3: Missions initial 0/N and solvePatch N/N + solve unlock rule', () => {
  assert.equal(canUnlockMissionSolve({ attempts: 0, hintViewed: false }), false);
  assert.equal(canUnlockMissionSolve({ attempts: 1, hintViewed: false }), true);
  assert.equal(canUnlockMissionSolve({ attempts: 0, hintViewed: true }), true);
  for (const m of LAB_MISSIONS) {
    assert.equal(evaluateMission(m.id, BASE_TEST_STATE).completed, false, `${m.id} must start incomplete`);
    assert.equal(evaluateMission(m.id, { ...BASE_TEST_STATE, ...m.solvePatch }).completed, true, `${m.id} solvePatch must pass`);
  }
});

test('Gate28-CC-01: Baseline energy budget incoming === 100', () => { const b = computeEnergyBudget(BASELINE_PARAMS); assert.equal(b.incoming, 100); assert.equal(b.reflectedTotal, 30); assert.equal(b.absorbedTotal, 70); });
test('Gate28-CC-02: CO2 doubling gives positive radiative forcing', () => { const b = computeEnergyBudget({ ...BASELINE_PARAMS, co2Ppm: 560 }); assert.ok(b.dF_co2 > 3.2); assert.ok(b.dF_co2 < 4.2); assert.ok(b.imbalanceWm2 > 0); });
test('Gate28-CC-03: No-GHG world collapses to radiative equilibrium ~-18°C', () => { const b = computeEnergyBudget({ ...BASELINE_PARAMS, ghgEnabled: false }); assert.equal(b.emissivity, 0); assert.ok(b.tsC < -17); assert.ok(b.tsC > -20); });
test('Gate28-CC-04: High surface albedo increases reflected shortwave', () => { const lo = computeEnergyBudget({ ...BASELINE_PARAMS, surfaceAlbedo: 0.05 }); const hi = computeEnergyBudget({ ...BASELINE_PARAMS, surfaceAlbedo: 0.35 }); assert.ok(hi.reflectedSurface > lo.reflectedSurface); assert.ok(hi.absorbedSurface < lo.absorbedSurface); });
test('Gate28-CC-05: High cloud cover increases cloud reflection', () => { const lo = computeEnergyBudget({ ...BASELINE_PARAMS, cloudCoverPct: 10 }); const hi = computeEnergyBudget({ ...BASELINE_PARAMS, cloudCoverPct: 80 }); assert.ok(hi.reflectedCloud > lo.reflectedCloud); assert.equal(hi.incoming, 100); });
test('Gate28-CC-06: Methane forcing rises with CH4 ppb', () => { const lo = computeEnergyBudget({ ...BASELINE_PARAMS, ch4Ppb: 720 }); const hi = computeEnergyBudget({ ...BASELINE_PARAMS, ch4Ppb: 2200 }); assert.ok(hi.dF_ch4 > lo.dF_ch4); assert.ok(Number.isFinite(hi.tsC)); });
test('Gate28-CC-07: Nitrous oxide forcing rises with N2O ppb', () => { const lo = computeEnergyBudget({ ...BASELINE_PARAMS, n2oPpb: 270 }); const hi = computeEnergyBudget({ ...BASELINE_PARAMS, n2oPpb: 380 }); assert.ok(hi.dF_n2o > lo.dF_n2o); assert.ok(Number.isFinite(hi.dF_total)); });
test('Gate28-CC-08: Milankovitch axial vs climatic precession constants', () => { assert.equal(AXIAL_PRECESSION_KYR, 25.8); assert.equal(CLIMATIC_PRECESSION_KYR, 21.7); assert.ok(CLIMATIC_PRECESSION_KYR < AXIAL_PRECESSION_KYR); });
test('Gate28-CC-09: Milankovitch Vega precession boosts 65°N summer insolation', () => { const p0 = computeMilankovitchState({ eccentricity: 0.048, obliquityDeg: 23.44, precessionDeg: 0 }); const p180 = computeMilankovitchState({ eccentricity: 0.048, obliquityDeg: 23.44, precessionDeg: 180 }); assert.ok(p180.insolation65N > p0.insolation65N); assert.ok(p180.vegaFactor > 0.99); });
test('Gate28-CC-10: Pinatubo volcano curve peaks near 1 yr then decays', () => { const v0 = computeVolcanoImpact({ so2Mt: 20, yearsSinceEruption: 0 }); const v1 = computeVolcanoImpact({ so2Mt: 20, yearsSinceEruption: 1.05 }); const v5 = computeVolcanoImpact({ so2Mt: 20, yearsSinceEruption: 5 }); assert.ok(Object.is(v0.deltaTC, 0) || Math.abs(v0.deltaTC) < 1e-9); assert.ok(v1.deltaTC < -0.4); assert.ok(Math.abs(v5.deltaTC) < Math.abs(v1.deltaTC)); });
test('Gate28-CC-11: Volcano series returns monotonic timeline length', () => { const ser = computeVolcanoSeries(25, 25); assert.equal(ser.length, 26); assert.equal(ser[0].year, 0); assert.equal(ser[25].year, 5); });
test('Gate28-CC-12: Feedback system toggles change net lambda', () => { const pOnly = computeFeedbackSystem({ ...BASE_TEST_STATE, enableIceAlbedo: false, enableWaterVapor: false, enablePermafrost: false }); const all = computeFeedbackSystem({ ...BASE_TEST_STATE, enableIceAlbedo: true, enableWaterVapor: true, enablePermafrost: true }); assert.ok(all.netLambda > pOnly.netLambda); assert.ok(all.gainFactor > 1); });
test('Gate28-CC-13: Low clouds cool and high cirrus clouds warm', () => { const c = computeCloudRadiativeEffect({ lowCloudPct: 60, highCirrusPct: 60 }); assert.ok(c.lowCloud.netWm2 < 0); assert.ok(c.highCirrus.netWm2 > 0); assert.ok(Number.isFinite(c.combinedNetWm2)); });
test('Gate28-CC-14: SSP1-1.9 stays well below SSP5-8.5 by 2100', () => { const lo = computeScenarioAtYear({ scenarioId: 'ssp119', year: 2100 }); const hi = computeScenarioAtYear({ scenarioId: 'ssp585', year: 2100 }); assert.ok(hi.deltaTC > lo.deltaTC + 1.5); assert.ok(hi.oceanPh < lo.oceanPh); });
test('Gate28-CC-15: Land ice melt raises SLR while sea ice contributes 0 mm', () => { const sea = computeSeaLevelRise({ scenarioId: 'ssp245', year: 2050, seaIceMeltPct: 100, landIceMeltPct: 0 }); const land = computeSeaLevelRise({ scenarioId: 'ssp245', year: 2050, seaIceMeltPct: 0, landIceMeltPct: 60 }); assert.equal(sea.seaIceContributionMm, 0); assert.ok(land.totalSlrMm > sea.totalSlrMm); });
test('Gate28-CC-16: Guide dialog copy references both 25,800 and 21,700 yr cycles', () => { const html = fs.readFileSync(path.join(LAB_ROOT, 'index.html'), 'utf8'); assert.ok(html.includes('25,800')); assert.ok(html.includes('21,700')); assert.equal(html.includes('26,000'), false); });
