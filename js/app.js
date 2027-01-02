/**
 * Earth Energy Budget & Climate Change — Main Application Controller (v2 Complete)
 * 8 Sub-views (1A..4B), 8 Auto-Graded Missions, 12 Quick Study Scenarios,
 * Zero-Idle-GPU on-demand rAF, Dynamic topSafe, Bidirectional Display Popover Sync,
 * Contextual Sidebar Controls & Offline PWA Registration.
 */

import { computeEnergyBudget } from './core/physics-energy-budget.js?v=47';
import { computeScenarioAtYear } from './core/physics-scenarios-slr.js?v=47';
import { QUICK_SCENARIOS, GLOSSARY_TERMS, getActiveParamSubview, computeDynamicMechanismSummary } from './core/scenarios.js?v=47';
import { LAB_MISSIONS, evaluateMission, canUnlockMissionSolve } from './core/missions.js?v=47';
import { drawStaticBackdrop, getDefaultLayerVisibility } from './render/backdrop.js?v=47';
import { renderMode1Radiation } from './render/mode1-energy-budget.js?v=47';
import { renderMode2Milankovitch, disposeMilankovitch3D } from './render/mode2-milankovitch.js?v=47';
import { renderMode3Feedbacks } from './render/mode3-feedbacks.js?v=47';
import { renderMode4ScenariosSlr } from './render/mode4-scenarios-slr.js?v=47';
import { renderLiveCharts } from './render/charts.js?v=47';
import { syncRangeSliderFills } from '../share/aurora-sidebar.js?v=13';
import { renderOfflineStaticMath, renderOfflineMixedHtml, renderOfflineTexToHtml } from '../share/math-core.js?v=13';
import { loadGeoData } from '../share/realworld/cartography-engine.js?v=13';
import { disposeGlobeEngine } from '../share/realworld/globe-engine.js?v=13';
import { disposeClimateDioramaEngine } from '../share/realworld/climate-diorama-engine.js?v=13';
import { onWebGLContextChange, registerDprSettleCallback } from '../share/realworld/diorama-core.js?v=13';
import {
  registerLabMissions,
  recordMissionComplete,
  markMissionAssisted,
  clearMissionAssisted,
  isMissionAssisted,
  recordSimInteract,
  bindSimInteractListeners
} from '../share/sim-gamification.js?v=13';

import { resetCanvasOverlayRects, measureStageHudAvoidRects } from '../share/canvas-labels.js?v=13';
import {
  parseSimBridgeParams,
  buildQuizEmbedUrl,
  stripEmbedParam,
  copyTextToClipboard,
  initBridgeMessenger
} from '../share/sim-bridge.js?v=13';

const LAB_KEY = 'climate-change-energy';
const CC_BRIDGE_SCHEMA = {
  validModes: ['mode1', 'mode2', 'mode3', 'mode4', 'charts'],
  subMap: {
    '1A': { mode: 'mode1', subKey: 'mode1SubView' }, '1B': { mode: 'mode1', subKey: 'mode1SubView' },
    '2A': { mode: 'mode2', subKey: 'mode2SubView' }, '2B': { mode: 'mode2', subKey: 'mode2SubView' }, '2C': { mode: 'mode2', subKey: 'mode2SubView' },
    '3A': { mode: 'mode3', subKey: 'mode3SubView' }, '3B': { mode: 'mode3', subKey: 'mode3SubView' },
    '4A': { mode: 'mode4', subKey: 'mode4SubView' }, '4B': { mode: 'mode4', subKey: 'mode4SubView' }
  },
  fields: [
    { key: 'co2Ppm', stateKey: 'co2Ppm', type: 'number', min: 180, max: 1000 },
    { key: 'ch4Ppb', stateKey: 'ch4Ppb', type: 'number', min: 300, max: 3000 },
    { key: 'cloudCoverPct', stateKey: 'cloudCoverPct', type: 'number', min: 0, max: 100 },
    { key: 'surfaceAlbedo', stateKey: 'surfaceAlbedo', type: 'number', min: 0.04, max: 0.5 },
    { key: 'eccentricity', stateKey: 'eccentricity', type: 'number', min: 0, max: 0.06 },
    { key: 'obliquityDeg', stateKey: 'obliquityDeg', type: 'number', min: 21.5, max: 24.5 },
    { key: 'so2Mt', stateKey: 'so2Mt', type: 'number', min: 0, max: 100 },
    { key: 'baseForcingWm2', stateKey: 'baseForcingWm2', type: 'number', min: 0, max: 10 },
    { key: 'ghgEnabled', stateKey: 'ghgEnabled', type: 'bool' },
    { key: 'mode2BFocus', stateKey: 'mode2BFocus', type: 'enum', allowed: ['volcano', 'tectonic', 'solar'] },
    { key: 'tectonicMode', stateKey: 'tectonicMode', type: 'enum', allowed: ['modern', 'pangaea', 'mountain'] }
  ]
};

const TIP_KEY = 'cc_tip_dismissed_v1';
const MISSIONS_DONE_KEY = 'cc_missions_done_v1';
const SHOW_ALL_PARAMS_KEY = 'cc_show_all_params_v1';
const SPEEDS = [0.5, 1, 2];

const ADVANCED_KEYS_BY_SUBVIEW = {
  '1A,1B': ['ch4Ppb', 'cloudCoverPct', 'aerosolPct'],
  '2A': ['precessionDeg'],
  '2B': ['volcanoYear'],
  '2C': ['paleoKyr'],
  '3A': ['enablePlanck', 'iceAlbedoGain', 'waterVaporGain', 'permafrostGain'],
  '4A': ['emissionCutPct', 'forestSinkPct']
};

const SUB_VIEWS = {
  mode1: [
    { key: '1A', label: 'งบประมาณ 100 หน่วย' },
    { key: '1B', label: 'โมเลกุล & ละอองลอย' }
  ],
  mode2: [
    { key: '2A', label: 'มิลานโควิตช์' },
    { key: '2B', label: 'ภูเขาไฟ & ทวีปเลื่อน' },
    { key: '2C', label: 'จุดมืด & บรรพภูมิอากาศ' }
  ],
  mode3: [
    { key: '3A', label: 'น้ำแข็ง ไอน้ำ & เพอร์มาฟรอสต์' },
    { key: '3B', label: 'เมฆชั้นต่ำ vs เมฆสูง' }
  ],
  mode4: [
    { key: '4A', label: 'ฉากทัศน์ & ปะการัง/pH' },
    { key: '4B', label: 'อาร์คิมิดีส & อ่าวไทย' }
  ]
};

const DEFAULT_STATE = {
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
  volcanoGuess: '',
  tectonicMode: 'modern',
  sunspotNumber: 95,
  maunderMode: false,
  paleoProxy: 'ice-core',
  paleoKyr: 20,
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
  speedIdx: 1,
  splitActive: false,
  layers: {
    showSecondaryLabels: true,
    showValues: true,
    showBackRadiation: true
  }
};

function isDarkMode() {
  const root = document.documentElement;
  return root.classList.contains('dark') || root.getAttribute('data-color-mode') === 'dark';
}

function syncThemeColorMeta() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isDarkMode() ? '#060b19' : '#f8fafc');
}

export function initClimateApp({ initAuroraSidebar, toggleColorMode }) {
  // Night-vision policy: strip from DOM without clearing localStorage
  if (document.documentElement.getAttribute('data-theme') === 'night-vision') {
    document.documentElement.removeAttribute('data-theme');
  }

  const state = structuredClone(DEFAULT_STATE);
  Object.assign(state.layers, getDefaultLayerVisibility(window.innerWidth, window.innerHeight));
  const camera3d = {
    yawDeg: 28,
    pitchDeg: 30,
    zoom: 1.0,
    fbYawDeg: -16,
    fbPitchDeg: 22,
    fbZoom: 1.0,
    slrYawDeg: -22,
    slrPitchDeg: 24,
    slrZoom: 1.0
  };
  let lastDtSec = 0;

  let activeMissionId = null;
  let missionAttemptCount = 0;
  let missionHintViewed = false;
  let missionSolveRevealed = false;
  let showAllParams = false;
  try { showAllParams = localStorage.getItem(SHOW_ALL_PARAMS_KEY) === '1'; } catch { /* ignore */ }
  const assistedDoneMissions = new Set();
  let completedMissions = new Set();
  try {
    const raw = JSON.parse(localStorage.getItem(MISSIONS_DONE_KEY) || '[]');
    if (Array.isArray(raw)) completedMissions = new Set(raw);
  } catch { /* ignore */ }
  const saveMissions = () => {
    try { localStorage.setItem(MISSIONS_DONE_KEY, JSON.stringify([...completedMissions])); } catch { /* ignore */ }
  };

  initAuroraSidebar?.({
    sidebarId: 'controlSidebar',
    toggleBtnId: 'ggSidebarToggleBtn',
    closeBtnId: 'ggSidebarCloseBtn',
    defaultOpenDesktop: true,
    currentLab: 'climate-change-energy'
  });
  registerLabMissions(LAB_KEY, LAB_MISSIONS.length);
  bindSimInteractListeners(LAB_KEY);
  syncThemeColorMeta();

  const collapseSidebarOnMobile = () => {
    if (window.innerWidth < 1100) {
      document.getElementById('ggSidebarCloseBtn')?.click();
    }
  };

  document.getElementById('ggColorModeBtn')?.addEventListener('click', () => {
    toggleColorMode?.();
    syncThemeColorMeta();
    invalidateMetrics();
    renderQuickControls();
    drawCurrent();
  });

  const guideDialog = document.getElementById('guideDialog');
  document.getElementById('openGuideBtn')?.addEventListener('click', () => guideDialog?.showModal?.());
  guideDialog?.addEventListener('click', (e) => {
    if (e.target === guideDialog) guideDialog.close?.();
  });

  const tipEl = document.getElementById('ccFirstTimeTip');
  try {
    if (tipEl && !localStorage.getItem(TIP_KEY)) tipEl.hidden = false;
  } catch {
    if (tipEl) tipEl.hidden = false;
  }
  const dismissTip = () => {
    if (!tipEl || tipEl.hidden) return;
    tipEl.hidden = true;
    try { localStorage.setItem(TIP_KEY, '1'); } catch { /* ignore */ }
  };
  document.getElementById('ccTipCloseBtn')?.addEventListener('click', dismissTip);

  const canvas = document.getElementById('ccCanvas');
  const ctx = canvas?.getContext('2d');
  const canvasWrap = document.getElementById('ccCanvasWrap');
  const mechBar = document.getElementById('ccMechanismBar');
  const missionHud = document.getElementById('ccMissionHud');
  const splitBtn = document.getElementById('ccSplitBtn');
  const quickWrap = document.getElementById('ccQuickWrap');
  const quickBar = document.getElementById('ccQuickBar');
  const quickToggleBtn = document.getElementById('ccQuickToggleBtn');
  let quickBarOpen = false;

  let cachedMetrics = null;
  let animRafId = 0;
  let lastTs = 0;
  let lastDrawTs = 0;
  let simTimeSec = 0;

  function invalidateMetrics() {
    cachedMetrics = null;
  }

  function getCachedMetrics() {
    const rect = canvasWrap?.getBoundingClientRect() || canvas?.getBoundingClientRect();
    const curW = rect && rect.width ? Math.round(rect.width) : 0;
    if (cachedMetrics && curW > 0 && Math.abs(curW - cachedMetrics.width) >= 2) cachedMetrics = null;
    if (cachedMetrics) return cachedMetrics;
    const width = Math.max(240, Math.round((rect && rect.width) || window.innerWidth));
    const height = Math.max(220, Math.round((rect && rect.height) || window.innerHeight));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const isShort = window.innerHeight <= 540 && window.innerWidth >= 560;
    const topBarEl = document.querySelector('.cc-stage-top');
    const measuredTop = topBarEl ? Math.ceil(topBarEl.getBoundingClientRect().height) + 14 : 60;
    const topSafe = Math.max(isShort ? 48 : 58, measuredTop);
    const mechVisible = Boolean(mechBar && !mechBar.hidden && window.innerWidth >= 1100);
    const extra4B = state.activeMode === 'mode4' && state.mode4SubView === '4B' ? 14 : 0;
    const quickVisible = Boolean(quickBarOpen && window.innerWidth < 1100 && !isShort && state.activeMode !== 'charts');
    let bottomSafe = isShort ? 56 : (window.innerWidth < 1100 ? (quickVisible ? 236 : 132 + extra4B) : (mechVisible ? 140 : 112));
    if (missionHud && !missionHud.hidden && !isShort) {
      const mRect = missionHud.getBoundingClientRect();
      const stageBot = rect ? rect.bottom : window.innerHeight;
      const mClear = mRect.height > 0 ? Math.ceil(stageBot - mRect.top) + 24 : 220;
      bottomSafe = Math.max(bottomSafe, Math.min(Math.round(height * 0.46), mClear));
    }
    cachedMetrics = { width, height, dpr, topSafe, bottomSafe, isDark: isDarkMode() };
    return cachedMetrics;
  }

  let assetRepaintPending = false;
  const scheduleAssetRepaint = () => {
    if (assetRepaintPending) return;
    assetRepaintPending = true;
    requestAnimationFrame(() => {
      assetRepaintPending = false;
      drawFrame();
    });
  };

  function drawFrame(extraOpts = {}) {
    if (!canvas || !ctx || state.activeMode === 'charts') return;
    const isOrbit = (state.activeMode === 'mode2' && state.mode2SubView === '2A')
      || (state.activeMode === 'mode3' && state.mode3SubView === '3A')
      || (state.activeMode === 'mode4' && state.mode4SubView === '4B');
    canvas.classList.toggle('is-grabbable', isOrbit);
    const m = getCachedMetrics();
    const tw = Math.round(m.width * m.dpr);
    const th = Math.round(m.height * m.dpr);
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
    }
    ctx.setTransform(m.dpr, 0, 0, m.dpr, 0, 0);
    const printWhite = Boolean(extraOpts.printWhite);
    drawStaticBackdrop(ctx, m.width, m.height, printWhite ? false : m.isDark, m.dpr);

    const stageRect = {
      x: 0,
      y: m.topSafe,
      w: m.width,
      h: Math.max(150, m.height - m.topSafe - m.bottomSafe)
    };
    resetCanvasOverlayRects();
    const urlViewCc = (new URLSearchParams(window.location.search || '').get('view') || '').toLowerCase();
    const preferDiagram2D = document.documentElement.classList.contains('gg-embed-mode') && urlViewCc !== '3d';
    const hudAvoidRects = measureStageHudAvoidRects(canvas);
    const opts = {
      isDark: printWhite ? false : m.isDark,
      dpr: m.dpr,
      dtSec: state.playing ? lastDtSec : 0,
      camera3d,
      preferDiagram2D,
      avoidRects: hudAvoidRects,
      canvasW: m.width,
      canvasH: m.height,
      printWhite,
      onAssetReady: scheduleAssetRepaint
    };

    let res = { droppedLabels: 0, pillRects: 0 };
    if (state.activeMode === 'mode1') {
      res = renderMode1Radiation(ctx, stageRect, state, simTimeSec, opts) || res;
    } else if (state.activeMode === 'mode2') {
      res = renderMode2Milankovitch(ctx, stageRect, state, camera3d, simTimeSec, opts) || res;
    } else if (state.activeMode === 'mode3') {
      res = renderMode3Feedbacks(ctx, stageRect, state, simTimeSec, opts) || res;
    } else if (state.activeMode === 'mode4') {
      res = renderMode4ScenariosSlr(ctx, stageRect, state, simTimeSec, opts) || res;
    }
    lastDtSec = 0;

    window.__ggTelemetry = {
      droppedLabels: res.droppedLabels || 0,
      pillRects: res.pillRects || 0,
      allowedCardRects: 0
    };
  }

  function updateMechanismSummary() {
    const sum = computeDynamicMechanismSummary(state);
    const t = document.getElementById('ccMechTitle');
    const b = document.getElementById('ccMechBody');
    if (t) t.textContent = sum.titleTh;
    if (b) b.textContent = sum.bodyTh;
    const slrDtEl = document.getElementById('ccSlrDtVal');
    if (slrDtEl) {
      const sc = computeScenarioAtYear(state);
      slrDtEl.textContent = `+${sc.deltaTC}°C (${sc.year})`;
    }
  }

  function syncShowAllParams(persist = false) {
    const chk = document.getElementById('chkShowAllParams');
    if (chk) chk.checked = showAllParams;
    if (persist) {
      try { localStorage.setItem(SHOW_ALL_PARAMS_KEY, showAllParams ? '1' : '0'); } catch { /* ignore */ }
    }
    document.querySelectorAll('.cc-advanced-details').forEach((det) => {
      if (showAllParams) det.open = true;
    });
  }

  function syncAdvancedIndicators() {
    document.querySelectorAll('.cc-advanced-details[data-adv-subview]').forEach((det) => {
      const sv = det.getAttribute('data-adv-subview');
      const keys = ADVANCED_KEYS_BY_SUBVIEW[sv] || [];
      let modified = 0;
      for (const k of keys) {
        if (state[k] !== DEFAULT_STATE[k]) modified += 1;
      }
      const badge = det.querySelector('.cc-adv-badge');
      if (badge) {
        if (modified > 0) {
          badge.hidden = false;
          badge.textContent = `ปรับแล้ว ${modified}`;
        } else {
          badge.hidden = true;
          badge.textContent = '';
        }
      }
    });
  }

  function autoExpandAdvancedForPatch(subview, patch) {
    if (!patch) return;
    document.querySelectorAll('.cc-advanced-details[data-adv-subview]').forEach((det) => {
      const raw = det.getAttribute('data-adv-subview') || '';
      if (subview && !raw.split(',').includes(subview)) return;
      const keys = ADVANCED_KEYS_BY_SUBVIEW[raw] || [];
      if (keys.some((k) => Object.prototype.hasOwnProperty.call(patch, k))) det.open = true;
    });
  }

  function recordMissionAttempt() {
    if (!activeMissionId) return;
    missionAttemptCount += 1;
    syncMissionSolveButton();
  }

  function syncMissionSolveButton() {
    const btn = document.getElementById('ccMissionSolveBtn');
    if (!btn) return;
    const unlocked = canUnlockMissionSolve({ attempts: missionAttemptCount, hintViewed: missionHintViewed });
    btn.disabled = !unlocked;
    btn.title = unlocked ? 'ตั้งค่าเฉลยพร้อมคำอธิบาย' : 'ลองปรับตัวแปรอย่างน้อย 1 ครั้ง หรือกดดูคำใบ้ก่อน';
  }

  function updateMissionHud() {
    if (!missionHud) return;
    if (!activeMissionId) {
      const wasVisible = !missionHud.hidden;
      missionHud.hidden = true;
      if (mechBar) mechBar.hidden = state.activeMode === 'charts';
      if (wasVisible) invalidateMetrics();
      return;
    }
    if (state.activeMode === 'charts') {
      missionHud.hidden = true;
      if (mechBar) mechBar.hidden = true;
      return;
    }
    const wasHidden = missionHud.hidden;
    if (mechBar) mechBar.hidden = true;
    missionHud.hidden = false;
    if (wasHidden) invalidateMetrics();
    const ev = evaluateMission(activeMissionId, state);
    if (!ev) return;
    document.getElementById('ccMissionHudTitle').textContent = ev.mission.titleTh;
    document.getElementById('ccMissionHudGoal').textContent = ev.mission.goalTh;
    document.getElementById('ccMissionHudBadge').textContent = `ขั้นตอนย่อย ${ev.passedCount}/${ev.totalCount}`;
    const ul = document.getElementById('ccMissionHudChecks');
    ul.innerHTML = ev.results.map((r) => `<li class="${r.pass ? 'is-pass' : ''}">${r.pass ? 'ผ่าน:' : 'รอ:'} ${r.label}</li>`).join('');
    const explainEl = document.getElementById('ccMissionHudExplain');
    if (explainEl) {
      if (missionSolveRevealed && ev.mission.solveExplanationTh) {
        explainEl.textContent = ev.mission.solveExplanationTh;
        explainEl.hidden = false;
      } else {
        explainEl.hidden = true;
      }
    }
    syncMissionSolveButton();
    invalidateMetrics();
    if (ev.completed) {
      const solvedBySelf = !isMissionAssisted(LAB_KEY, activeMissionId);
      if (!completedMissions.has(activeMissionId) || (solvedBySelf && assistedDoneMissions.has(activeMissionId))) {
        if (solvedBySelf) assistedDoneMissions.delete(activeMissionId);
        else assistedDoneMissions.add(activeMissionId);
        completedMissions.add(activeMissionId);
        saveMissions();
        renderDiscoverLists();
        recordMissionComplete(LAB_KEY, activeMissionId, { solvedBySelf });
      }
    }
  }

  function drawCurrent() {
    updateMechanismSummary();
    updateMissionHud();
    if (state.activeMode === 'charts' || state.splitActive) {
      renderLiveCharts(state, isDarkMode());
    }
    if (state.activeMode !== 'charts') {
      drawFrame();
    }
  }

  // Zero-Idle-GPU on-demand rAF loop
  function stopAnim() {
    if (animRafId) {
      cancelAnimationFrame(animRafId);
      animRafId = 0;
    }
    lastTs = 0;
  }

  function tick(ts) {
    if (!state.playing || document.hidden || state.activeMode === 'charts') {
      stopAnim();
      return;
    }
    if (lastDrawTs && ts - lastDrawTs < 15.5) {
      animRafId = requestAnimationFrame(tick);
      return;
    }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    lastDrawTs = ts;
    lastDtSec = dt * SPEEDS[state.speedIdx];
    simTimeSec += lastDtSec;
    drawFrame();
    animRafId = requestAnimationFrame(tick);
  }

  function setPlaying(next) {
    state.playing = Boolean(next);
    const playBtn = document.getElementById('ccPlayBtn');
    const statusEl = document.getElementById('ccDockStatus');
    playBtn?.classList.toggle('is-playing', state.playing);
    playBtn?.setAttribute('aria-pressed', String(state.playing));
    if (statusEl) statusEl.textContent = state.playing ? `กำลังเล่น (${SPEEDS[state.speedIdx]}×)` : 'หยุดนิ่ง';
    if (state.playing && state.activeMode !== 'charts' && !document.hidden) {
      if (!animRafId) animRafId = requestAnimationFrame(tick);
    } else {
      stopAnim();
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAnim();
    else if (state.playing && state.activeMode !== 'charts' && !animRafId) animRafId = requestAnimationFrame(tick);
  });

  function renderSubViewBar() {
    const bar = document.getElementById('ccSubViewBar');
    if (!bar) return;
    const views = SUB_VIEWS[state.activeMode] || [];
    const cur = state.activeMode === 'mode1'
      ? state.mode1SubView
      : (state.activeMode === 'mode2' ? state.mode2SubView : (state.activeMode === 'mode3' ? state.mode3SubView : state.mode4SubView));
    bar.innerHTML = views.map((v) => {
      const act = cur === v.key;
      return `<button type="button" class="cc-chip-btn${act ? ' is-active' : ''}" data-subview="${v.key}" aria-pressed="${act}">${v.label}</button>`;
    }).join('');
    bar.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-subview');
        if (state.activeMode === 'mode1') state.mode1SubView = key;
        else if (state.activeMode === 'mode2') state.mode2SubView = key;
        else if (state.activeMode === 'mode3') state.mode3SubView = key;
        else if (state.activeMode === 'mode4') state.mode4SubView = key;
        renderSubViewBar();
        syncContextualSidebar();
        renderQuickControls();
        invalidateMetrics();
        drawCurrent();
      });
    });
  }

  function syncContextualSidebar() {
    const activeKey = getActiveParamSubview(state);
    document.querySelectorAll('.cc-subview-group').forEach((el) => {
      const keys = (el.getAttribute('data-param-subview') || '').split(',');
      el.hidden = activeKey === 'charts' ? false : !keys.includes(activeKey);
    });
    document.querySelectorAll('[data-layer-mode]').forEach((el) => {
      const req = el.getAttribute('data-layer-mode');
      el.hidden = req !== state.activeMode;
    });
  }

  function syncDependentSliderStates() {
    const setDis = (ids, disabled) => {
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el) {
          el.disabled = Boolean(disabled);
          el.closest('.cc-field')?.classList.toggle('is-disabled', Boolean(disabled));
        }
      }
    };
    setDis(['slCo2', 'slCh4'], !state.ghgEnabled);
    setDis(['slIceGain'], !state.enableIceAlbedo);
    setDis(['slWvGain'], !state.enableWaterVapor);
    setDis(['slPfGain'], !state.enablePermafrost);
    const co2ValEl = document.getElementById('slCo2Val');
    if (co2ValEl) {
      co2ValEl.textContent = state.ghgEnabled ? `${state.co2Ppm} ppm` : 'ปิดเรือนกระจก (0 ppm ก๊าซเรือนกระจก)';
    }
    const qCo2 = document.getElementById('ccq_co2Ppm');
    const qCo2Val = document.getElementById('ccqv_co2Ppm');
    if (qCo2) {
      qCo2.disabled = !state.ghgEnabled;
      qCo2.closest('.cc-quick-slider')?.classList.toggle('is-disabled', !state.ghgEnabled);
    }
    if (qCo2Val) {
      qCo2Val.textContent = state.ghgEnabled ? `${state.co2Ppm} ppm` : 'ปิดเรือนกระจก (0 ppm)';
    }
  }

  function renderQuickControls() {
    if (!quickWrap || !quickBar) return;
    const isMobile3Zone = window.innerWidth < 1100 && window.innerHeight > 540;
    const allow = (isMobile3Zone || quickBarOpen) && window.innerWidth < 1100 && window.innerHeight > 540 && state.activeMode !== 'charts';
    quickWrap.hidden = !allow;
    if (quickToggleBtn) {
      const expanded = isMobile3Zone
        ? Boolean(document.getElementById('controlSidebar')?.classList.contains('is-open'))
        : Boolean(allow);
      quickToggleBtn.setAttribute('aria-expanded', String(expanded));
      quickToggleBtn.classList.toggle('is-active', expanded);
    }
    if (!allow) return;
    const sv = getActiveParamSubview(state);
    const chip = (attr, val, active, label) => `<button type="button" class="cc-quick-btn${active ? ' is-active' : ''}" ${attr}="${val}" aria-pressed="${Boolean(active)}">${label}</button>`;
    const sld = (key, label, min, max, step, val, txt) => `<div class="cc-quick-slider"><label for="ccq_${key}">${label}</label><input type="range" id="ccq_${key}" data-ccq-key="${key}" min="${min}" max="${max}" step="${step}" value="${val}"><span class="cc-quick-val" id="ccqv_${key}">${txt}</span></div>`;
    let html = '';
    if (sv === '1A') {
      html = sld('co2Ppm', 'CO₂', 280, 800, 10, state.co2Ppm, state.ghgEnabled ? `${state.co2Ppm} ppm` : 'ปิดเรือนกระจก (0 ppm)')
        + sld('cloudCoverPct', 'เมฆ', 0, 100, 1, state.cloudCoverPct, `${state.cloudCoverPct}%`);
    } else if (sv === '1B') {
      html = sld('co2Ppm', 'CO₂', 280, 800, 10, state.co2Ppm, state.ghgEnabled ? `${state.co2Ppm} ppm` : 'ปิดเรือนกระจก (0 ppm)')
        + sld('aerosolPct', 'ละอองลอย', 0, 100, 1, state.aerosolPct, `${state.aerosolPct}%`);
    } else if (sv === '2A') {
      html = sld('eccentricity', 'ความรี', 0.005, 0.058, 0.001, state.eccentricity, Number(state.eccentricity).toFixed(3))
        + sld('obliquityDeg', 'เอียงแกน', 0, 30, 0.1, state.obliquityDeg, `${Number(state.obliquityDeg).toFixed(1)}°`);
    } else if (sv === '2B') {
      html = `<div class="cc-quick-row">${chip('data-ccq-volguess', 'warm', state.volcanoGuess === 'warm', 'โลกร้อนขึ้น?')}${chip('data-ccq-volguess', 'cool', state.volcanoGuess === 'cool', 'โลกเย็นลง?')}</div>`
        + sld('so2Mt', 'SO₂ ภูเขาไฟ', 0, 60, 2, state.so2Mt, `${state.so2Mt} Mt`)
        + `<div class="cc-quick-row">${chip('data-ccq-tec', 'modern', state.tectonicMode === 'modern', 'ปัจจุบัน')}${chip('data-ccq-tec', 'pangaea', state.tectonicMode === 'pangaea', 'พันเจีย')}</div>`;
    } else if (sv === '2C') {
      html = sld('sunspotNumber', 'จุดมืดดวงอาทิตย์', 0, 220, 5, state.sunspotNumber, `${state.sunspotNumber}`)
        + `<div class="cc-quick-row">${chip('data-ccq-maunder', '1', state.maunderMode, 'ยุคมอนเดอร์')}</div>`;
    } else if (sv === '3A') {
      html = sld('baseForcingWm2', 'แรงกระตุ้น ΔF', 1.0, 8.5, 0.1, state.baseForcingWm2, `${Number(state.baseForcingWm2).toFixed(1)} W/m²`)
        + `<div class="cc-quick-row">${chip('data-ccq-fb', 'enableIceAlbedo', state.enableIceAlbedo, 'น้ำแข็ง')}${chip('data-ccq-fb', 'enableWaterVapor', state.enableWaterVapor, 'ไอน้ำ')}${chip('data-ccq-fb', 'enablePermafrost', state.enablePermafrost, 'CH₄')}</div>`;
    } else if (sv === '3B') {
      html = sld('lowCloudPct', 'เมฆต่ำ', 0, 100, 2, state.lowCloudPct, `${state.lowCloudPct}%`)
        + sld('highCirrusPct', 'เมฆสูง', 0, 100, 2, state.highCirrusPct, `${state.highCirrusPct}%`);
    } else if (sv === '4A') {
      html = `<div class="cc-quick-row">${chip('data-ccq-ssp', 'ssp119', state.scenarioId === 'ssp119', 'SSP1-1.9')}${chip('data-ccq-ssp', 'ssp245', state.scenarioId === 'ssp245', 'SSP2-4.5')}${chip('data-ccq-ssp', 'ssp585', state.scenarioId === 'ssp585', 'SSP5-8.5')}</div>`
        + sld('year', 'ปี ค.ศ.', 1850, 2100, 1, state.year, `${state.year}`);
    } else if (sv === '4B') {
      html = sld('seaIceMeltPct', 'น้ำแข็งทะเล', 0, 100, 5, state.seaIceMeltPct, `${state.seaIceMeltPct}%`)
        + sld('landIceMeltPct', 'น้ำแข็งบก', 0, 100, 5, state.landIceMeltPct, `${state.landIceMeltPct}%`);
    }
    quickBar.innerHTML = html;
    syncRangeSliderFills(quickBar);
    quickBar.querySelectorAll('input[data-ccq-key]').forEach((inp) => {
      const k = inp.getAttribute('data-ccq-key');
      inp.addEventListener('input', () => {
        const raw = Number(inp.value);
        state[k] = raw;
        const vEl = document.getElementById(`ccqv_${k}`);
        if (vEl) {
          if (k === 'co2Ppm') vEl.textContent = `${raw} ppm`;
          else if (k === 'eccentricity') vEl.textContent = raw.toFixed(3);
          else if (k === 'obliquityDeg') vEl.textContent = `${raw.toFixed(1)}°`;
          else if (k === 'so2Mt') vEl.textContent = `${raw} Mt`;
          else if (k === 'baseForcingWm2') vEl.textContent = `${raw.toFixed(1)} W/m²`;
          else if (k === 'year' || k === 'sunspotNumber') vEl.textContent = `${raw}`;
          else vEl.textContent = `${raw}%`;
        }
        syncControlsFromState({ skipQuick: true });
        drawCurrent();
      });
    });
    const bindBtn = (sel, fn) => quickBar.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => { fn(b); syncControlsFromState(); drawCurrent(); }));
    bindBtn('[data-ccq-volguess]', (b) => {
      state.volcanoGuess = b.getAttribute('data-ccq-volguess');
      state.mode2BFocus = 'volcano';
      state.so2Mt = Math.max(40, state.so2Mt);
      state.volcanoYear = 1.0;
    });
    bindBtn('[data-ccq-tec]', (b) => { state.tectonicMode = b.getAttribute('data-ccq-tec'); state.mode2BFocus = 'tectonic'; });
    bindBtn('[data-ccq-maunder]', () => { state.maunderMode = !state.maunderMode; });
    bindBtn('[data-ccq-fb]', (b) => { const k = b.getAttribute('data-ccq-fb'); state[k] = !state[k]; });
    bindBtn('[data-ccq-ssp]', (b) => { state.scenarioId = b.getAttribute('data-ccq-ssp'); });
  }

  const openBottomSheetForParams = () => {
    const sb = document.getElementById('controlSidebar');
    if (!sb) return;
    if (!sb.classList.contains('is-open')) document.getElementById('ggSidebarToggleBtn')?.click();
    document.querySelector('.cc-sb-tab[data-sb-tab="params"]')?.click();
    quickToggleBtn?.setAttribute('aria-expanded', 'true');
    quickToggleBtn?.classList.add('is-active');
  };

  quickToggleBtn?.addEventListener('click', () => {
    if (window.innerWidth < 1100 && window.innerHeight > 540) {
      const sb = document.getElementById('controlSidebar');
      if (sb?.classList.contains('is-open')) {
        document.getElementById('ggSidebarCloseBtn')?.click();
        quickToggleBtn.setAttribute('aria-expanded', 'false');
        quickToggleBtn.classList.remove('is-active');
      } else {
        openBottomSheetForParams();
      }
      return;
    }
    quickBarOpen = !quickBarOpen;
    dismissTip();
    renderQuickControls();
    invalidateMetrics();
    drawCurrent();
  });

  document.getElementById('ccChartsSheetBtn')?.addEventListener('click', openBottomSheetForParams);
  document.getElementById('ggSidebarCloseBtn')?.addEventListener('click', () => {
    quickToggleBtn?.setAttribute('aria-expanded', 'false');
    quickToggleBtn?.classList.remove('is-active');
  });
  document.getElementById('chkShowAllParams')?.addEventListener('change', (e) => {
    showAllParams = e.target.checked;
    syncShowAllParams(true);
  });

  function syncControlsFromState(opts = {}) {
    const bindVal = (id, val, txtId, txt) => {
      const el = document.getElementById(id);
      if (el) el.value = String(val);
      const tv = document.getElementById(txtId);
      if (tv) tv.textContent = txt;
    };
    const bindChk = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.checked = Boolean(val);
    };

    bindChk('chkGhgEnabled', state.ghgEnabled);
    bindVal('slCo2', state.co2Ppm, 'slCo2Val', state.ghgEnabled ? `${state.co2Ppm} ppm` : 'ปิดเรือนกระจก (0 ppm ก๊าซเรือนกระจก)');
    syncDependentSliderStates();
    bindVal('slCh4', state.ch4Ppb, 'slCh4Val', `${state.ch4Ppb} ppb`);
    bindVal('slAlbedo', state.surfaceAlbedo, 'slAlbedoVal', Number(state.surfaceAlbedo).toFixed(3));
    bindVal('slCloud', state.cloudCoverPct, 'slCloudVal', `${state.cloudCoverPct}%`);
    bindVal('slAerosol', state.aerosolPct, 'slAerosolVal', `${state.aerosolPct}%`);
    bindVal('slEcc', state.eccentricity, 'slEccVal', Number(state.eccentricity).toFixed(3));
    bindVal('slObliq', state.obliquityDeg, 'slObliqVal', `${Number(state.obliquityDeg).toFixed(1)}°`);
    bindVal('slPrec', state.precessionDeg, 'slPrecVal', `${state.precessionDeg}°`);
    bindVal('slSo2', state.so2Mt, 'slSo2Val', `${state.so2Mt} Mt`);
    bindVal('slVolYear', state.volcanoYear, 'slVolYearVal', `${Number(state.volcanoYear).toFixed(1)} ปี`);
    bindVal('slSunspots', state.sunspotNumber, 'slSunspotsVal', `${state.sunspotNumber}`);
    bindChk('chkMaunderMin', state.maunderMode);
    bindVal('slPaleoKyr', state.paleoKyr, 'slPaleoKyrVal', `${state.paleoKyr} kyr`);
    document.querySelectorAll('[data-paleo-proxy]').forEach((b) => {
      const act = b.getAttribute('data-paleo-proxy') === state.paleoProxy;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });
    const spEl = document.getElementById('slSunspots');
    if (spEl) spEl.disabled = Boolean(state.maunderMode);

    bindVal('slBaseForcing', state.baseForcingWm2, 'slBaseForcingVal', `${Number(state.baseForcingWm2).toFixed(1)} W/m²`);
    bindChk('chkFbPlanck', state.enablePlanck);
    bindChk('chkFbIce', state.enableIceAlbedo);
    bindChk('chkFbWv', state.enableWaterVapor);
    bindChk('chkFbPf', state.enablePermafrost);
    bindVal('slIceGain', state.iceAlbedoGain, 'slIceGainVal', Number(state.iceAlbedoGain).toFixed(2));
    bindVal('slWvGain', state.waterVaporGain, 'slWvGainVal', Number(state.waterVaporGain).toFixed(2));
    bindVal('slPfGain', state.permafrostGain, 'slPfGainVal', Number(state.permafrostGain).toFixed(2));
    bindVal('slLowCloud', state.lowCloudPct, 'slLowCloudVal', `${state.lowCloudPct}%`);
    bindVal('slHighCirrus', state.highCirrusPct, 'slHighCirrusVal', `${state.highCirrusPct}%`);

    const selSsp = document.getElementById('selSsp');
    if (selSsp) selSsp.value = state.scenarioId;
    const customBox = document.getElementById('ccCustomPolicyBox');
    if (customBox) customBox.hidden = state.scenarioId !== 'custom';
    bindVal('slYear', state.year, 'slYearVal', `${state.year}`);
    bindVal('slEmissionCut', state.emissionCutPct, 'slEmissionCutVal', `${state.emissionCutPct}%`);
    bindVal('slForestSink', state.forestSinkPct, 'slForestSinkVal', `${state.forestSinkPct}%`);
    bindVal('slSeaIce', state.seaIceMeltPct, 'slSeaIceVal', `${state.seaIceMeltPct}%`);
    bindVal('slLandIce', state.landIceMeltPct, 'slLandIceVal', `${state.landIceMeltPct}%`);

    document.querySelectorAll('[data-vol-guess]').forEach((b) => {
      const act = b.getAttribute('data-vol-guess') === state.volcanoGuess;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });
    document.querySelectorAll('[data-m2b-focus]').forEach((b) => {
      const act = b.getAttribute('data-m2b-focus') === state.mode2BFocus;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });
    document.getElementById('ccVolcanoControls').hidden = state.mode2BFocus !== 'volcano';
    document.getElementById('ccTectonicControls').hidden = state.mode2BFocus !== 'tectonic';
    document.querySelectorAll('[data-tectonic]').forEach((b) => {
      const act = b.getAttribute('data-tectonic') === state.tectonicMode;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });

    document.querySelectorAll('[data-layer-sync]').forEach((el) => {
      const k = el.getAttribute('data-layer-sync');
      el.checked = Boolean(state.layers[k]);
    });
    syncDependentSliderStates();
    syncAdvancedIndicators();
    syncRangeSliderFills(document);
    if (!opts.skipQuick && (quickBarOpen || (window.innerWidth < 1100 && window.innerHeight > 540)) && !quickBar?.contains(document.activeElement)) {
      renderQuickControls();
    }
  }

  function setMode(mode) {
    state.activeMode = mode;
    document.body.classList.toggle('cc-stage-view', mode !== 'charts');
    document.querySelectorAll('[role="tab"][data-mode]').forEach((btn) => {
      btn.setAttribute('aria-selected', String(btn.getAttribute('data-mode') === mode));
    });
    const stagePanel = document.getElementById('panelStage');
    const chartsPanel = document.getElementById('panelCharts');
    if (mode === 'charts') {
      stopAnim();
      if (state.splitActive) {
        state.splitActive = false;
        document.body.classList.remove('cc-split-active');
        splitBtn?.setAttribute('aria-pressed', 'false');
      }
      stagePanel.hidden = true;
      chartsPanel.hidden = false;
    } else {
      stagePanel.hidden = false;
      chartsPanel.hidden = !state.splitActive;
      renderSubViewBar();
      syncContextualSidebar();
      if (state.playing && !document.hidden && !animRafId) animRafId = requestAnimationFrame(tick);
    }
    renderQuickControls();
    invalidateMetrics();
    drawCurrent();
  }

  function renderDiscoverLists() {
    const pTxt = document.getElementById('ccMissionProgress');
    if (pTxt) pTxt.textContent = `ภารกิจสำเร็จ ${completedMissions.size}/${LAB_MISSIONS.length}`;
    const mList = document.getElementById('ccMissionList');
    if (mList) {
      mList.innerHTML = LAB_MISSIONS.map((m) => `
        <button type="button" class="cc-mission-btn${completedMissions.has(m.id) ? ' is-done' : ''}" data-mission="${m.id}">
          <strong>${completedMissions.has(m.id) ? '[ผ่าน] ' : ''}${m.titleTh}</strong>
          <small>${m.goalTh}</small>
        </button>`).join('');
      mList.querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeMissionId = btn.getAttribute('data-mission');
          missionAttemptCount = 0;
          missionHintViewed = false;
          missionSolveRevealed = false;
          clearMissionAssisted(LAB_KEY, activeMissionId);
          const m = LAB_MISSIONS.find((x) => x.id === activeMissionId);
          document.getElementById('ccMissionHudHint').hidden = true;
          const exEl = document.getElementById('ccMissionHudExplain');
          if (exEl) exEl.hidden = true;
          if (m?.solvePatch) autoExpandAdvancedForPatch(m.solvePatch.mode1SubView || m.solvePatch.mode2SubView || m.solvePatch.mode3SubView || m.solvePatch.mode4SubView, m.solvePatch);
          if (state.activeMode === 'charts' && m?.solvePatch?.activeMode) {
            setMode(m.solvePatch.activeMode);
          } else {
            updateMissionHud();
            drawCurrent();
          }
          collapseSidebarOnMobile();
        });
      });
    }

    const pList = document.getElementById('ccPresetList');
    if (pList) {
      pList.innerHTML = QUICK_SCENARIOS.map((s) => `
        <button type="button" class="cc-preset-btn" data-preset="${s.id}">
          <strong>${s.titleTh}</strong>
          <small>${s.descTh}</small>
        </button>`).join('');
      pList.querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => {
          const preset = QUICK_SCENARIOS.find((x) => x.id === btn.getAttribute('data-preset'));
          if (!preset) return;
          recordMissionAttempt();
          Object.assign(state, preset.patch);
          autoExpandAdvancedForPatch(preset.subView, preset.patch);
          syncControlsFromState();
          setMode(preset.mode);
          collapseSidebarOnMobile();
        });
      });
    }
  }

  // Bind topbar mode tabs
  document.querySelectorAll('[role="tab"][data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.getAttribute('data-mode')));
  });

  // Bind sidebar sub-tabs
  document.querySelectorAll('.cc-sb-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.getAttribute('data-sb-tab');
      document.querySelectorAll('.cc-sb-tab').forEach((t) => {
        const on = t === tab;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', String(on));
      });
      document.querySelectorAll('.cc-sb-pane').forEach((p) => {
        p.hidden = p.getAttribute('data-sb-pane') !== target;
      });
    });
  });

  // Bind sliders & checkboxes
  const onRange = (id, key, fmt) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', () => {
      recordMissionAttempt();
      state[key] = Number(el.value);
      const valEl = document.getElementById(`${id}Val`);
      if (valEl) valEl.textContent = fmt(state[key]);
      syncAdvancedIndicators();
      drawCurrent();
    });
  };
  const onChk = (id, key) => {
    document.getElementById(id)?.addEventListener('change', (e) => {
      state[key] = e.target.checked;
      syncDependentSliderStates();
      drawCurrent();
    });
  };

  onChk('chkGhgEnabled', 'ghgEnabled');
  onRange('slCo2', 'co2Ppm', (v) => `${v} ppm`);
  onRange('slCh4', 'ch4Ppb', (v) => `${v} ppb`);
  onRange('slAlbedo', 'surfaceAlbedo', (v) => Number(v).toFixed(3));
  onRange('slCloud', 'cloudCoverPct', (v) => `${v}%`);
  onRange('slAerosol', 'aerosolPct', (v) => `${v}%`);
  onRange('slEcc', 'eccentricity', (v) => Number(v).toFixed(3));
  onRange('slObliq', 'obliquityDeg', (v) => `${Number(v).toFixed(1)}°`);
  onRange('slPrec', 'precessionDeg', (v) => `${v}°`);
  onRange('slSo2', 'so2Mt', (v) => `${v} Mt`);
  onRange('slVolYear', 'volcanoYear', (v) => `${Number(v).toFixed(1)} ปี`);
  onRange('slSunspots', 'sunspotNumber', (v) => `${v}`);
  onRange('slPaleoKyr', 'paleoKyr', (v) => `${v} kyr`);
  document.getElementById('chkMaunderMin')?.addEventListener('change', (e) => {
    state.maunderMode = e.target.checked;
    const spEl = document.getElementById('slSunspots');
    if (spEl) spEl.disabled = state.maunderMode;
    drawCurrent();
  });
  document.querySelectorAll('[data-paleo-proxy]').forEach((b) => {
    b.addEventListener('click', () => {
      state.paleoProxy = b.getAttribute('data-paleo-proxy');
      syncControlsFromState();
      drawCurrent();
    });
  });

  onRange('slBaseForcing', 'baseForcingWm2', (v) => `${Number(v).toFixed(1)} W/m²`);
  onChk('chkFbPlanck', 'enablePlanck');
  onChk('chkFbIce', 'enableIceAlbedo');
  onChk('chkFbWv', 'enableWaterVapor');
  onChk('chkFbPf', 'enablePermafrost');
  onRange('slIceGain', 'iceAlbedoGain', (v) => Number(v).toFixed(2));
  onRange('slWvGain', 'waterVaporGain', (v) => Number(v).toFixed(2));
  onRange('slPfGain', 'permafrostGain', (v) => Number(v).toFixed(2));
  onRange('slLowCloud', 'lowCloudPct', (v) => `${v}%`);
  onRange('slHighCirrus', 'highCirrusPct', (v) => `${v}%`);

  onRange('slYear', 'year', (v) => `${v}`);
  onRange('slEmissionCut', 'emissionCutPct', (v) => `${v}%`);
  onRange('slForestSink', 'forestSinkPct', (v) => `${v}%`);
  onRange('slSeaIce', 'seaIceMeltPct', (v) => `${v}%`);
  onRange('slLandIce', 'landIceMeltPct', (v) => `${v}%`);
  document.getElementById('selSsp')?.addEventListener('change', (e) => {
    state.scenarioId = e.target.value;
    const customBox = document.getElementById('ccCustomPolicyBox');
    if (customBox) customBox.hidden = state.scenarioId !== 'custom';
    drawCurrent();
  });

  document.querySelectorAll('[data-vol-guess]').forEach((b) => {
    b.addEventListener('click', () => {
      state.volcanoGuess = b.getAttribute('data-vol-guess');
      state.mode2BFocus = 'volcano';
      state.so2Mt = Math.max(40, state.so2Mt);
      state.volcanoYear = 1.0;
      syncControlsFromState();
      drawCurrent();
    });
  });

  document.querySelectorAll('[data-m2b-focus]').forEach((b) => {
    b.addEventListener('click', () => {
      state.mode2BFocus = b.getAttribute('data-m2b-focus');
      syncControlsFromState();
      drawCurrent();
    });
  });
  document.querySelectorAll('[data-tectonic]').forEach((b) => {
    b.addEventListener('click', () => {
      state.tectonicMode = b.getAttribute('data-tectonic');
      syncControlsFromState();
      drawCurrent();
    });
  });
  document.getElementById('btnResetCam2A')?.addEventListener('click', () => {
    camera3d.yawDeg = 28; camera3d.pitchDeg = 30; camera3d.zoom = 1.0;
    drawFrame();
  });

  // Bidirectional layer sync
  document.querySelectorAll('[data-layer-sync]').forEach((el) => {
    el.addEventListener('change', () => {
      const k = el.getAttribute('data-layer-sync');
      state.layers[k] = el.checked;
      document.querySelectorAll(`[data-layer-sync="${k}"]`).forEach((other) => { other.checked = el.checked; });
      drawFrame();
    });
  });

  // Display popover (anchored to trigger button, click-outside & Esc dismiss)
  const dispBtn = document.getElementById('ccDisplayBtn');
  const dispPop = document.getElementById('ccDisplayPopover');
  const closePop = () => {
    if (dispPop) dispPop.hidden = true;
    dispBtn?.setAttribute('aria-expanded', 'false');
  };
  dispBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = dispPop.hidden;
    dispPop.hidden = !open;
    dispBtn.setAttribute('aria-expanded', String(open));
    if (open && dispPop) {
      const r = dispBtn.getBoundingClientRect();
      dispPop.style.top = `${Math.min(window.innerHeight - 160, Math.round(r.bottom + 8))}px`;
      dispPop.style.right = `${Math.max(12, Math.round(window.innerWidth - r.right))}px`;
    }
  });
  document.getElementById('ccDisplayCloseBtn')?.addEventListener('click', closePop);
  document.addEventListener('click', (e) => {
    if (dispPop && !dispPop.hidden && !dispPop.contains(e.target) && e.target !== dispBtn && !dispBtn?.contains(e.target)) {
      closePop();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dispPop && !dispPop.hidden) closePop();
  });

  // Split 50:50 — auto-collapse sidebar on desktop so left stage is 100% unobstructed
  splitBtn?.addEventListener('click', () => {
    const next = !state.splitActive;
    state.splitActive = next;
    if (next && document.body.classList.contains('gg-sidebar-open')) {
      document.getElementById('ggSidebarCloseBtn')?.click();
    }
    document.body.classList.toggle('cc-split-active', next);
    splitBtn.setAttribute('aria-pressed', String(next));
    const chartsPanel = document.getElementById('panelCharts');
    if (chartsPanel) chartsPanel.hidden = !next && state.activeMode !== 'charts';
    invalidateMetrics();
    renderQuickControls();
    drawCurrent();
  });

  // Mechanism bar collapse toggle (strict 2-way mutual exclusion with Mission HUD)
  document.getElementById('ccMechToggleBtn')?.addEventListener('click', (e) => {
    const body = document.getElementById('ccMechBody');
    const hide = !body.hidden;
    if (!hide && activeMissionId) {
      activeMissionId = null;
      if (missionHud) missionHud.hidden = true;
      invalidateMetrics();
    }
    body.hidden = hide;
    e.currentTarget.textContent = hide ? 'ขยาย' : 'ย่อ';
    e.currentTarget.setAttribute('aria-expanded', String(!hide));
  });

  // Mission HUD actions
  document.getElementById('ccMissionHudCloseBtn')?.addEventListener('click', () => {
    activeMissionId = null;
    updateMissionHud();
    invalidateMetrics();
    drawCurrent();
  });
  document.getElementById('ccMissionHintBtn')?.addEventListener('click', () => {
    const ev = evaluateMission(activeMissionId, state);
    if (!ev) return;
    missionHintViewed = true;
    const h = document.getElementById('ccMissionHudHint');
    h.textContent = ev.mission.hintTh;
    h.hidden = false;
    syncMissionSolveButton();
    invalidateMetrics();
    drawCurrent();
  });
  document.getElementById('ccMissionSolveBtn')?.addEventListener('click', () => {
    if (!canUnlockMissionSolve({ attempts: missionAttemptCount, hintViewed: missionHintViewed })) return;
    const ev = evaluateMission(activeMissionId, state);
    if (!ev) return;
    if (!ev.completed) markMissionAssisted(LAB_KEY, activeMissionId);
    missionSolveRevealed = true;
    Object.assign(state, ev.mission.solvePatch);
    autoExpandAdvancedForPatch(ev.mission.solvePatch.mode1SubView || ev.mission.solvePatch.mode2SubView || ev.mission.solvePatch.mode3SubView || ev.mission.solvePatch.mode4SubView, ev.mission.solvePatch);
    syncControlsFromState();
    setMode(ev.mission.solvePatch.activeMode || state.activeMode);
  });

  // Transport dock
  document.getElementById('ccPlayBtn')?.addEventListener('click', () => {
    const willPlay = !state.playing;
    setPlaying(willPlay);
    if (willPlay) recordSimInteract(LAB_KEY, 'run');
  });
  document.getElementById('ccSpeedBtn')?.addEventListener('click', (e) => {
    state.speedIdx = (state.speedIdx + 1) % SPEEDS.length;
    e.currentTarget.textContent = `${SPEEDS[state.speedIdx]}×`;
    if (state.playing) document.getElementById('ccDockStatus').textContent = `กำลังเล่น (${SPEEDS[state.speedIdx]}×)`;
  });
  document.getElementById('ccResetBtn')?.addEventListener('click', () => {
    setPlaying(false);
    clearMissionAssisted(LAB_KEY);
    simTimeSec = 0;
    camera3d.yawDeg = 28; camera3d.pitchDeg = 30; camera3d.zoom = 1.0;
    camera3d.fbYawDeg = -16; camera3d.fbPitchDeg = 22; camera3d.fbZoom = 1.0;
    camera3d.slrYawDeg = -22; camera3d.slrPitchDeg = 24; camera3d.slrZoom = 1.0;
    Object.assign(state, structuredClone(DEFAULT_STATE), {
      activeMode: state.activeMode,
      mode1SubView: state.mode1SubView,
      mode2SubView: state.mode2SubView,
      mode3SubView: state.mode3SubView,
      mode4SubView: state.mode4SubView
    });
    Object.assign(state.layers, getDefaultLayerVisibility(window.innerWidth, window.innerHeight));
    renderSubViewBar();
    syncContextualSidebar();
    syncControlsFromState();
    renderQuickControls();
    drawCurrent();
  });

  // 3D Orbit pointer drag & wheel zoom for Mode 2A, 3A & 4B (lower Gulf diorama)
  let dragStart = null;
  canvas?.addEventListener('pointerdown', (e) => {
    if (state.activeMode === 'mode2' && state.mode2SubView === '2A') {
      dismissTip();
      dragStart = { kind: 'm2a', x: e.clientX, y: e.clientY, yaw: camera3d.yawDeg, pitch: camera3d.pitchDeg };
      canvas.setPointerCapture?.(e.pointerId);
    } else if (state.activeMode === 'mode3' && state.mode3SubView === '3A') {
      dismissTip();
      dragStart = { kind: 'fb', x: e.clientX, y: e.clientY, yaw: camera3d.fbYawDeg, pitch: camera3d.fbPitchDeg };
      canvas.setPointerCapture?.(e.pointerId);
    } else if (state.activeMode === 'mode4' && state.mode4SubView === '4B') {
      dismissTip();
      dragStart = { kind: 'slr', x: e.clientX, y: e.clientY, yaw: camera3d.slrYawDeg, pitch: camera3d.slrPitchDeg };
      canvas.setPointerCapture?.(e.pointerId);
    }
  });
  canvas?.addEventListener('pointermove', (e) => {
    if (!dragStart) return;
    const dx = (e.clientX - dragStart.x) * 0.45;
    const dy = (e.clientY - dragStart.y) * 0.35;
    if (dragStart.kind === 'm2a') {
      camera3d.yawDeg = dragStart.yaw - dx;
      camera3d.pitchDeg = Math.max(8, Math.min(72, dragStart.pitch + dy));
    } else if (dragStart.kind === 'fb') {
      camera3d.fbYawDeg = Math.max(-75, Math.min(75, dragStart.yaw - dx));
      camera3d.fbPitchDeg = Math.max(6, Math.min(72, dragStart.pitch + dy));
    } else if (dragStart.kind === 'slr') {
      camera3d.slrYawDeg = Math.max(-75, Math.min(75, dragStart.yaw - dx));
      camera3d.slrPitchDeg = Math.max(6, Math.min(72, dragStart.pitch + dy));
    }
    drawFrame();
  });
  const endDrag = () => { dragStart = null; };
  canvas?.addEventListener('pointerup', endDrag);
  canvas?.addEventListener('pointercancel', endDrag);
  canvas?.addEventListener('wheel', (e) => {
    const is2A = state.activeMode === 'mode2' && state.mode2SubView === '2A';
    const is3A = state.activeMode === 'mode3' && state.mode3SubView === '3A';
    const is4B = state.activeMode === 'mode4' && state.mode4SubView === '4B';
    if (!is2A && !is3A && !is4B) return;
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.92 : 1.08;
    if (is2A) camera3d.zoom = Math.max(0.68, Math.min(1.85, camera3d.zoom * factor));
    else if (is3A) camera3d.fbZoom = Math.max(0.68, Math.min(1.85, camera3d.fbZoom * factor));
    else camera3d.slrZoom = Math.max(0.68, Math.min(1.85, camera3d.slrZoom * factor));
    drawFrame();
  }, { passive: false });

  onWebGLContextChange((ev) => {
  if (ev === 'restored') drawCurrent();
});
registerDprSettleCallback(() => drawCurrent());
window.addEventListener('pagehide', () => {
    disposeClimateDioramaEngine();
    disposeGlobeEngine();
  });

  const splitNarrowMql = window.matchMedia?.('(max-width: 1099px)');
  const enforceSplitViewportGuard = () => {
    if (!state.splitActive) return false;
    if (splitNarrowMql?.matches || window.innerWidth < 1100) {
      state.splitActive = false;
      document.body.classList.remove('cc-split-active');
      splitBtn?.setAttribute('aria-pressed', 'false');
      const chartsPanel = document.getElementById('panelCharts');
      if (chartsPanel && state.activeMode !== 'charts') chartsPanel.hidden = true;
      return true;
    }
    return false;
  };
  if (splitNarrowMql) {
    const onSplitMediaChange = (e) => {
      if (e.matches && enforceSplitViewportGuard()) {
        invalidateMetrics();
        renderQuickControls();
        drawCurrent();
      }
    };
    if (typeof splitNarrowMql.addEventListener === 'function') {
      splitNarrowMql.addEventListener('change', onSplitMediaChange);
    } else if (typeof splitNarrowMql.addListener === 'function') {
      splitNarrowMql.addListener(onSplitMediaChange);
    }
  }

  window.addEventListener('resize', () => {
    enforceSplitViewportGuard();
    invalidateMetrics();
    renderQuickControls();
    drawCurrent();
  });

  // Watch sidebar toggle class on body so cached canvas metrics update cleanly
  if (typeof MutationObserver === 'function') {
    const mo = new MutationObserver(() => {
      invalidateMetrics();
      drawCurrent();
    });
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Offline Glossary Popover (hover + click pin + keyboard focus/Escape + viewport clamp)
  const termPop = document.getElementById('ccTermPopover');
  let activeTermBtn = null;
  let termOpenedByHover = false;
  const closeTermPop = () => {
    if (!termPop || termPop.hidden) return;
    termPop.hidden = true;
    activeTermBtn?.setAttribute('aria-expanded', 'false');
    activeTermBtn = null;
    termOpenedByHover = false;
  };
  const showTermPop = (trigger, fromHover = false) => {
    if (!termPop || !trigger) return;
    const entry = GLOSSARY_TERMS[trigger.getAttribute('data-term')];
    if (!entry) return;
    if (activeTermBtn && activeTermBtn !== trigger) activeTermBtn.setAttribute('aria-expanded', 'false');
    activeTermBtn = trigger;
    termOpenedByHover = fromHover;
    trigger.setAttribute('aria-expanded', 'true');
    const formulaHtml = entry.formulaLatex
      ? `<div class="cc-term-formula">${renderOfflineTexToHtml(entry.formulaLatex, false)}</div>`
      : '';
    termPop.innerHTML = `<strong>${entry.term} — ${entry.titleTh}</strong><p>${renderOfflineMixedHtml(entry.descTh)}</p>${formulaHtml}`;
    termPop.hidden = false;
    const tr = trigger.getBoundingClientRect();
    const vw = window.innerWidth || 360;
    const vh = window.innerHeight || 640;
    const popW = Math.min(286, Math.max(200, vw - 24));
    termPop.style.width = `${popW}px`;
    const popH = Math.max(72, termPop.getBoundingClientRect().height || 96);
    const left = Math.max(12, Math.min(vw - popW - 12, tr.left + tr.width * 0.5 - popW * 0.5));
    let top = tr.bottom + 8;
    if (top + popH > vh - 12) top = Math.max(12, tr.top - popH - 8);
    termPop.style.left = `${Math.round(left)}px`;
    termPop.style.top = `${Math.round(top)}px`;
  };
  document.querySelectorAll('[data-term]').forEach((btn) => {
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') showTermPop(btn, true); });
    btn.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch' && termOpenedByHover) closeTermPop(); });
    btn.addEventListener('focus', () => showTermPop(btn, true));
    btn.addEventListener('blur', () => { if (termOpenedByHover) closeTermPop(); });
    btn.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (activeTermBtn === btn && termPop && !termPop.hidden && !termOpenedByHover) closeTermPop();
      else showTermPop(btn, false);
    });
  });
  document.addEventListener('pointerdown', (e) => {
    if (termPop && !termPop.hidden && !termPop.contains(e.target) && !e.target?.closest?.('[data-term]')) closeTermPop();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTermPop(); });
  window.addEventListener('scroll', () => { if (termOpenedByHover) closeTermPop(); }, true);
  window.addEventListener('resize', closeTermPop);

  // Mobile bottom-sheet swipe-down-to-close gesture
  (function initSheetSwipe() {
    const sb = document.getElementById('controlSidebar');
    if (!sb) return;
    const surface = sb.querySelector('.gg-aurora-surface');
    const bodyEl = sb.querySelector('.gg-sidebar-body');
    const mql = window.matchMedia?.('(max-width: 1099px) and (min-height: 541px)');
    let tracking = false, dragging = false, sy = 0, sx = 0, st = 0, dyVal = 0;
    const resetVis = () => { sb.classList.remove('is-dragging-sheet'); sb.style.removeProperty('--sheet-drag-y'); };
    sb.addEventListener('touchstart', (e) => {
      if (!mql?.matches || !sb.classList.contains('is-open') || e.touches.length !== 1) return;
      const t = e.touches[0], tgt = e.target;
      const inHead = tgt instanceof Element && !tgt.closest('button,a,input,select') && (tgt.closest('.gg-sidebar-header') || (surface && t.clientY <= surface.getBoundingClientRect().top + 28));
      const inBodyTop = tgt instanceof Element && bodyEl?.contains(tgt) && bodyEl.scrollTop <= 0 && !tgt.closest('button,a,input,select,summary');
      if (!inHead && !inBodyTop) return;
      tracking = true; dragging = false; sx = t.clientX; sy = t.clientY; st = performance.now(); dyVal = 0;
    }, { passive: true });
    sb.addEventListener('touchmove', (e) => {
      if (!tracking || e.touches.length !== 1) return;
      const t = e.touches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (!dragging) {
        if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
        if (dy > 6 && dy > Math.abs(dx) * 1.15) { dragging = true; sb.classList.add('is-dragging-sheet'); }
        else { tracking = false; return; }
      }
      dyVal = Math.max(0, dy);
      sb.style.setProperty('--sheet-drag-y', `${dyVal.toFixed(1)}px`);
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    sb.addEventListener('touchend', () => {
      if (!tracking) return;
      const vy = dyVal / Math.max(16, performance.now() - st);
      const shouldClose = dragging && (dyVal >= Math.min(84, (surface?.getBoundingClientRect().height || 360) * 0.24) || (dyVal >= 36 && vy >= 0.45));
      tracking = false; dragging = false; dyVal = 0; resetVis();
      if (shouldClose) document.getElementById('ggSidebarCloseBtn')?.click();
    }, { passive: true });
    sb.addEventListener('touchcancel', () => { tracking = false; dragging = false; dyVal = 0; resetVis(); }, { passive: true });
  }());

  const ccBridgeParsed = parseSimBridgeParams(window.location.search || '', CC_BRIDGE_SCHEMA);
  if (ccBridgeParsed.isEmbed) document.documentElement.classList.add('gg-embed-mode');
  if (ccBridgeParsed.patch.activeMode) state.activeMode = ccBridgeParsed.patch.activeMode;
  for (const [k, v] of Object.entries(ccBridgeParsed.patch)) {
    if (k !== 'viewMode' && k !== 'g' && k !== 'activeMode' && k in state) state[k] = v;
  }

  function bindCopyQuizLinkButton(btnId, buildUrlFn) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    btn.addEventListener('click', async () => {
      const url = buildUrlFn();
      const ok = await copyTextToClipboard(url);
      const span = btn.querySelector('span');
      const prev = span ? span.textContent : '';
      if (span) span.textContent = ok ? 'คัดลอกลิงก์แล้ว' : 'คัดลอกไม่สำเร็จ';
      btn.setAttribute('data-copied', ok ? '1' : '0');
      window.setTimeout(() => {
        if (span) span.textContent = prev || 'คัดลอกลิงก์ฝังข้อสอบ';
        btn.removeAttribute('data-copied');
      }, 1800);
    });
  }
  function updateEmbedOpenFullHref(btnId) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    const isEmbed = document.documentElement.classList.contains('gg-embed-mode');
    btn.hidden = !isEmbed;
    if (isEmbed) btn.href = stripEmbedParam(window.location.href);
  }

  bindCopyQuizLinkButton('ccCopyQuizLinkBtn', () => buildQuizEmbedUrl(window.location.href, { mode: state.activeMode, sub: state[`${state.activeMode}SubView`] || '', co2Ppm: state.co2Ppm }));
  updateEmbedOpenFullHref('ccEmbedOpenFullBtn');
  const ccBridge = initBridgeMessenger({
    labSlug: LAB_KEY,
    onTheme({ colorMode }) {
      if (colorMode === 'light' || colorMode === 'dark') {
        document.documentElement.setAttribute('data-color-mode', colorMode);
        document.documentElement.classList.toggle('dark', colorMode === 'dark');
        cachedMetrics = null;
        drawCurrent();
      }
    }
  });
  ccBridge.notifyReady(state.activeMode);
  // Initial render
  renderOfflineStaticMath(document);
  window.addEventListener('pagehide', () => disposeMilankovitch3D());
  document.body.classList.toggle('cc-stage-view', state.activeMode !== 'charts');
  syncShowAllParams(false);
  renderSubViewBar();
  syncContextualSidebar();
  syncControlsFromState();
  renderDiscoverLists();
  drawCurrent();
  loadGeoData().then(() => drawCurrent()).catch(() => {});
  document.fonts?.ready?.then(() => drawCurrent()).catch(() => {});
  window.addEventListener('gg-fonts-ready', () => drawCurrent(), { once: true });

  window.__ccBudgetSnapshot = () => computeEnergyBudget(state);
  window.__ccExportDiagramPng = () => {
    drawFrame({ printWhite: true });
    const url = canvas ? canvas.toDataURL('image/png') : '';
    drawFrame({ printWhite: false });
    return url;
  };
}
