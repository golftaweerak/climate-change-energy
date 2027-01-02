/**
 * Mode 2 Renderer — 2A: 3D Milankovitch Orbit & Precession Cone | 2B: Volcano SO2 & Plate Tectonics
 * Strictly ZERO ctx.roundRect calls on the stage canvas (Zero Pill-Badge Rule).
 */

import {
  computeMilankovitchState,
  computeVolcanoImpact,
  computeTectonicClimate,
  computeSolarCycleState,
  computeIceCore800KyrSeries,
  computePaleoProxyState
} from '../core/physics-milankovitch.js?v=48';
import { getCleanLabelColors, flushCleanLabels, drawCleanLabel, getSoftCloudStamp } from './backdrop.js?v=48';
import { renderRealWorldGlobe } from '../../share/realworld/globe-engine.js?v=13';
import { drawWorldBasemap, clipToProjectionSphere, isPointOnWorldLand } from '../../share/realworld/cartography-engine.js?v=13';
import { StreamlineField2D } from '../../share/realworld/flow-streamlines.js?v=13';
import { drawDeepSpaceBackdrop2D, drawSun2D, drawTexturedPlanet2D } from '../../share/realworld/astro-canvas-2d.js?v=13';
import { createEarthDayNightMaterial } from '../../share/realworld/solar-system-atlas.js?v=13';
import { createOrbitRibbon3D, updateOrbitRibbon3D } from '../../share/realworld/trajectory-ribbons-3d.js?v=13';
import * as THREE from '../../share/vendor/three.module.min.js';
import { getSharedWebGLRenderer, setSharedRendererSize, DIORAMA_TONE_MAPPING, DIORAMA_TONE_EXPOSURE, onWebGLContextChange, isWebGLContextLost } from '../../share/realworld/diorama-core.js?v=13';

let milankovitch3D = null;
const _milUpVec = new THREE.Vector3(0, 1, 0);
const _milAxisVec = new THREE.Vector3();
const _milProjTmp = new THREE.Vector3();
const ORBIT_SEGMENTS = 96;
const PREC_SEGMENTS = 48;
const orbitPtsCache = Array.from({ length: ORBIT_SEGMENTS + 1 }, () => ({ x: 0, y: 0, z: 0 }));
const refPtsCache = Array.from({ length: ORBIT_SEGMENTS + 1 }, () => ({ x: 0, y: 0, z: 0 }));
const precPtsCache = Array.from({ length: PREC_SEGMENTS + 1 }, () => ({ x: 0, y: 0, z: 0 }));

export function disposeMilankovitch3D() {
  if (!milankovitch3D) return;
  try {
    milankovitch3D.scene.traverse((obj) => {
      if (obj.geometry?.dispose) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => { if (m?.dispose) m.dispose(); });
      }
    });
  } catch { /* ignore */ }
  milankovitch3D = null;
}
onWebGLContextChange?.(() => {
  if (isWebGLContextLost?.()) disposeMilankovitch3D();
});

function ensureMilankovitch3D(onReady) {
  if (milankovitch3D) return milankovitch3D;
  const renderer = getSharedWebGLRenderer?.();
  if (!renderer) return null;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 40);

  const sunGroup = new THREE.Group();
  // View-space GLSL limb-darkened Sun photosphere (100% radially symmetric, zero UV pole smudge!)
  const sunCoreMat = new THREE.ShaderMaterial({
    uniforms: {},
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPosW = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vPosW);
        float mu = max(dot(N, V), 0.0);
        float limb = pow(mu, 0.48);
        vec3 edgeCol = vec3(0.95, 0.52, 0.06);
        vec3 midCol = vec3(1.0, 0.86, 0.24);
        vec3 coreCol = vec3(1.0, 0.99, 0.90);
        vec3 col = mix(edgeCol, midCol, smoothstep(0.0, 0.65, limb));
        col = mix(col, coreCol, smoothstep(0.55, 1.0, limb));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const sunCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 28, 24),
    sunCoreMat
  );
  // Soft feathered radial solar corona Sprite (ZERO hard-edged outer sphere!)
  const coronaTex = (() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const o = c.getContext('2d');
    const g = o.createRadialGradient(64, 64, 12, 64, 64, 64);
    g.addColorStop(0.0, 'rgba(254, 240, 138, 0.92)');
    g.addColorStop(0.28, 'rgba(251, 191, 36, 0.52)');
    g.addColorStop(0.62, 'rgba(234, 88, 12, 0.16)');
    g.addColorStop(1.0, 'rgba(234, 88, 12, 0.0)');
    o.fillStyle = g;
    o.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const sunHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: coronaTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  sunHalo.scale.set(1.18, 1.18, 1);
  sunGroup.add(sunCore, sunHalo);
  scene.add(sunGroup);

  const orbitRibbon = createOrbitRibbon3D(THREE, { maxPoints: ORBIT_SEGMENTS + 1, width: 0.036, color: 0x38bdf8, opacity: 0.90, closed: true });
  const refRibbon = createOrbitRibbon3D(THREE, { maxPoints: ORBIT_SEGMENTS + 1, width: 0.018, color: 0x94a3b8, opacity: 0.42, closed: true });
  const precRibbon = createOrbitRibbon3D(THREE, { maxPoints: PREC_SEGMENTS + 1, width: 0.024, color: 0xfbbf24, opacity: 0.78, closed: true });
  scene.add(orbitRibbon, refRibbon, precRibbon);

  const earthPivot = new THREE.Group();
  const earthMat = createEarthDayNightMaterial(THREE, { onReady, isDark: true });
  const earthMesh = new THREE.Mesh(new THREE.SphereGeometry(0.19, 32, 24), earthMat);
  const axisGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, -0.44, 0),
    new THREE.Vector3(0, 0.44, 0)
  ]);
  const axisMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.88, 10),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
  );
  const nArrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.032, 0.09, 10),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  nArrow.position.set(0, 0.46, 0);
  earthPivot.add(earthMesh, axisMesh, nArrow);
  axisGeo.dispose();
  scene.add(earthPivot);

  const periDot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const aphDot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  scene.add(periDot, aphDot);

  milankovitch3D = {
    scene, camera, sunGroup, orbitRibbon, refRibbon, precRibbon,
    earthPivot, earthMesh, earthMat, periDot, aphDot
  };
  return milankovitch3D;
}

const tectonicFlowField = new StreamlineField2D(900, 5);
const AERO_N = 48;
const aeroSeeds = new Float32Array(AERO_N * 2);
for (let i = 0; i < AERO_N; i += 1) {
  aeroSeeds[i * 2] = ((i * 0.6180339887) % 1);
  aeroSeeds[i * 2 + 1] = ((i * 0.7548776662) % 1);
}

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
  const printWhite = Boolean(opts.printWhite);
  const spaceDark = !printWhite;
  const pal = getCleanLabelColors(spaceDark);
  const mil = computeMilankovitchState(state);
  const { x, y, w, h } = stageRect;
  const canvasW = opts.canvasW || (x + w);
  const canvasH = opts.canvasH || (y + h);
  const narrow = w < 600;
  const cx = Math.max(x + 24 + w * 0.46, x + w * 0.50);
  const cy = y + h * 0.49;
  const scale = Math.max(54, Math.min(w * 0.30, h * 0.36)) * (camera.zoom || 1);
  const yaw = ((camera.yawDeg || 28) * Math.PI) / 180;
  const pitch = ((camera.pitchDeg || 30) * Math.PI) / 180;

  // Deep-Space Observatory backdrop in BOTH Dark & Light modes (pure white only for printWhite export)
  drawDeepSpaceBackdrop2D(ctx, canvasW, canvasH, { printWhite, starCount: 95, nebula: true });

  // Exaggerate visual eccentricity slightly so students clearly see 0.005 vs 0.058
  const visE = Math.min(0.42, mil.eccentricity * 6.5);
  const a = 1.15;
  const b = a * Math.sqrt(1 - visE * visE);
  const cFocus = a * visE;

  // Hold paused Earth at fixed perihelion (orbAngle = 0) so precession visibly tilts North Pole toward/away from Sun!
  const orbAngle = state.playing ? (timeSec * 0.55) % (Math.PI * 2) : 0;
  const ex = Math.cos(orbAngle) * a;
  const ez = Math.sin(orbAngle) * b;
  const tiltRad = (mil.obliquityDeg * Math.PI) / 180;
  const precRad = (mil.precessionDeg * Math.PI) / 180;
  const axisVec = {
    x: Math.sin(tiltRad) * Math.cos(precRad),
    y: Math.cos(tiltRad),
    z: Math.sin(tiltRad) * Math.sin(precRad)
  };
  const axisLen = 0.52;

  const sunP = project3D({ x: cFocus, y: 0, z: 0 }, cx, cy, yaw, pitch, scale);
  const periP = project3D({ x: a, y: 0, z: 0 }, cx, cy, yaw, pitch, scale);
  const aphP = project3D({ x: -a, y: 0, z: 0 }, cx, cy, yaw, pitch, scale);
  const earthP = project3D({ x: ex, y: 0, z: ez }, cx, cy, yaw, pitch, scale);
  const nPole = project3D({ x: ex + axisVec.x * axisLen, y: axisVec.y * axisLen, z: ez + axisVec.z * axisLen }, cx, cy, yaw, pitch, scale);

  const canUseWebGL = !opts.preferDiagram2D && !printWhite && !isWebGLContextLost?.();
  const m3d = canUseWebGL ? ensureMilankovitch3D(opts.onAssetReady) : null;
  let rendered3D = false;

  if (m3d) {
    try {
      const dist = 3.85 / Math.max(0.65, Math.min(1.8, camera.zoom || 1));
      m3d.camera.aspect = Math.max(0.5, w / Math.max(1, h));
      m3d.camera.position.set(
        dist * Math.cos(pitch) * Math.sin(yaw),
        dist * Math.sin(pitch),
        dist * Math.cos(pitch) * Math.cos(yaw)
      );
      m3d.camera.lookAt(0, 0, 0);
      m3d.camera.updateProjectionMatrix();

      m3d.sunGroup.position.set(cFocus, 0, 0);
      m3d.periDot.position.set(a, 0, 0);
      m3d.aphDot.position.set(-a, 0, 0);

      for (let i = 0; i <= ORBIT_SEGMENTS; i += 1) {
        const th = (i / ORBIT_SEGMENTS) * Math.PI * 2;
        orbitPtsCache[i].x = Math.cos(th) * a;
        orbitPtsCache[i].y = 0;
        orbitPtsCache[i].z = Math.sin(th) * b;
        refPtsCache[i].x = Math.cos(th) * a;
        refPtsCache[i].y = 0;
        refPtsCache[i].z = Math.sin(th) * a;
      }
      for (let i = 0; i <= PREC_SEGMENTS; i += 1) {
        const phi = (i / PREC_SEGMENTS) * Math.PI * 2;
        precPtsCache[i].x = ex + Math.sin(tiltRad) * Math.cos(phi) * axisLen;
        precPtsCache[i].y = Math.cos(tiltRad) * axisLen;
        precPtsCache[i].z = ez + Math.sin(tiltRad) * Math.sin(phi) * axisLen;
      }
      updateOrbitRibbon3D(m3d.orbitRibbon, orbitPtsCache, { cameraPos: m3d.camera.position, width: 0.036, color: 0x38bdf8, opacity: 0.90, closed: true });
      updateOrbitRibbon3D(m3d.refRibbon, refPtsCache, { cameraPos: m3d.camera.position, width: 0.018, color: 0x94a3b8, opacity: 0.42, closed: true });
      updateOrbitRibbon3D(m3d.precRibbon, precPtsCache, { cameraPos: m3d.camera.position, width: 0.024, color: 0xfbbf24, opacity: 0.80, closed: true });

      m3d.earthPivot.position.set(ex, 0, ez);
      m3d.earthPivot.rotation.set(0, 0, 0);
      _milAxisVec.set(axisVec.x, axisVec.y, axisVec.z).normalize();
      m3d.earthPivot.quaternion.setFromUnitVectors(_milUpVec, _milAxisVec);
      m3d.earthMesh.rotation.y = state.playing ? (timeSec * 0.65) : 1.7;

      const sdx = cFocus - ex;
      const sdz = -ez;
      const sdLen = Math.hypot(sdx, sdz) || 1;
      if (m3d.earthMat?.uniforms?.uSunDir) {
        m3d.earthMat.uniforms.uSunDir.value.set(sdx / sdLen, 0, sdz / sdLen);
      }

      const renderer = getSharedWebGLRenderer();
      const prevTM = renderer.toneMapping;
      const prevExp = renderer.toneMappingExposure;
      try {
        setSharedRendererSize(w, h, opts.dpr || 1);
        renderer.setClearColor(0x000000, 0);
        renderer.toneMapping = DIORAMA_TONE_MAPPING;
        renderer.toneMappingExposure = DIORAMA_TONE_EXPOSURE;
        renderer.render(m3d.scene, m3d.camera);
        ctx.drawImage(renderer.domElement, x, y, w, h);
        rendered3D = true;
      } finally {
        renderer.toneMapping = prevTM;
        renderer.toneMappingExposure = prevExp;
      }
    } catch {
      rendered3D = false;
    }
  }

  if (!rendered3D) {
    // Pure 2D Deep-Space Observatory fallback (also used for ?embed=1 & printWhite export)
    ctx.save();
    ctx.strokeStyle = printWhite ? 'rgba(2, 132, 199, 0.72)' : 'rgba(56, 189, 248, 0.78)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i <= 96; i += 1) {
      const th = (i / 96) * Math.PI * 2;
      const p = project3D({ x: Math.cos(th) * a, y: 0, z: Math.sin(th) * b }, cx, cy, yaw, pitch, scale);
      if (i === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    }
    ctx.stroke();

    ctx.strokeStyle = printWhite ? 'rgba(71, 85, 105, 0.42)' : 'rgba(148, 163, 184, 0.42)';
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let i = 0; i <= 72; i += 1) {
      const th = (i / 72) * Math.PI * 2;
      const p = project3D({ x: Math.cos(th) * a, y: 0, z: Math.sin(th) * a }, cx, cy, yaw, pitch, scale);
      if (i === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    }
    ctx.stroke();
    ctx.restore();

    // Sun via shared astro-canvas-2d kit
    drawSun2D(ctx, sunP.sx, sunP.sy, narrow ? 15 : 20, { printWhite });

    // Precession circle halo above Earth's north pole
    ctx.save();
    ctx.strokeStyle = printWhite ? 'rgba(217, 119, 6, 0.75)' : 'rgba(251, 191, 36, 0.68)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.4;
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

    // Earth axis line
    const sPole = project3D({ x: ex - axisVec.x * axisLen, y: -axisVec.y * axisLen, z: ez - axisVec.z * axisLen }, cx, cy, yaw, pitch, scale);
    ctx.save();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(sPole.sx, sPole.sy);
    ctx.lineTo(nPole.sx, nPole.sy);
    ctx.stroke();
    ctx.restore();

    const rawSunX = (cFocus - ex) / Math.hypot(cFocus - ex, -ez || 1e-6);
    const rawSunZ = -ez / Math.hypot(cFocus - ex, -ez || 1e-6);
    const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const sx1 = rawSunX * cyaw + rawSunZ * syaw;
    const sz1 = -rawSunX * syaw + rawSunZ * cyaw;
    const sy2 = -sz1 * sp;
    const sz2 = sz1 * cp;
    drawTexturedPlanet2D(ctx, {
      bodyId: 'earth',
      x: earthP.sx,
      y: earthP.sy,
      r: narrow ? 16 : 22,
      sunAngleRad: Math.atan2(-sy2, sx1),
      axialTiltRad: Math.atan2(axisVec.x * cyaw + axisVec.z * syaw, axisVec.y * cp - (-axisVec.x * syaw + axisVec.z * cyaw) * sp),
      spinRad: state.playing ? timeSec * 0.65 : 1.7,
      showNightLights: !printWhite,
      printWhite,
      onReady: opts.onAssetReady
    });

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(periP.sx, periP.sy, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.arc(aphP.sx, aphP.sy, 3.2, 0, Math.PI * 2); ctx.fill();
  }

  const showSec = state.layers?.showSecondaryLabels !== false;
  const queue = [];
  if (rendered3D && m3d) {
    const projCam = (wx, wy, wz) => {
      _milProjTmp.set(wx, wy, wz).project(m3d.camera);
      return {
        sx: x + (_milProjTmp.x * 0.5 + 0.5) * w,
        sy: y + (-_milProjTmp.y * 0.5 + 0.5) * h
      };
    };
    const pPeri3 = projCam(a, 0, 0);
    const pAph3 = projCam(-a, 0, 0);
    const pNorth3 = projCam(ex + axisVec.x * axisLen, axisVec.y * axisLen, ez + axisVec.z * axisLen);
    queue.push(
      { text: `ใกล้สุด ${mil.perihelionAU} AU`, sx: pPeri3.sx, sy: pPeri3.sy + (narrow ? 42 : 52), priority: 1, opts: { fontSize: narrow ? 10 : 11, tier: 'primary' } },
      { text: `ไกลสุด ${mil.aphelionAU} AU`, sx: pAph3.sx, sy: pAph3.sy + 24, priority: 1, opts: { fontSize: narrow ? 10 : 11, tier: 'primary' } },
      { text: `ชี้${mil.poleStarTh}`, sx: pNorth3.sx, sy: pNorth3.sy - 20, priority: 1, opts: { fontSize: narrow ? 10.5 : 11.5, tier: 'primary' } }
    );
  } else {
    queue.push(
      { text: `ใกล้สุด ${mil.perihelionAU} AU`, sx: periP.sx + 48, sy: periP.sy + 68, priority: 1, opts: { fontSize: narrow ? 10 : 11, align: 'left', tier: 'primary' } },
      { text: `ไกลสุด ${mil.aphelionAU} AU`, sx: aphP.sx, sy: aphP.sy + 20, priority: 1, opts: { fontSize: narrow ? 10 : 11, tier: 'primary' } },
      { text: `ชี้${mil.poleStarTh}`, sx: nPole.sx, sy: nPole.sy - 16, priority: 1, opts: { fontSize: narrow ? 10.5 : 11.5, tier: 'primary' } }
    );
  }
  queue.push({ text: `65°N ฤดูร้อน: ${mil.insolation65N} W/m² (${mil.deltaInsolation65N >= 0 ? '+' : ''}${mil.deltaInsolation65N}) • คาบส่ายภูมิอากาศ 21.7 kyr`, sx: x + w * 0.5, sy: y + h - 18, priority: 1, opts: { fontSize: narrow ? 9.5 : 11.5, tier: 'primary' } });
  if (showSec && !narrow) {
    queue.push({ text: 'วงกลมเทียบ (e = 0)', sx: aphP.sx + 20, sy: aphP.sy - 28, priority: 2, opts: { fontSize: 10, tier: 'secondary' } });
  }
  flushCleanLabels(ctx, queue, { minX: x + 10, maxX: x + w - 10, minY: y + 6, maxY: y + h - 6 }, { isDark: spaceDark, palette: pal, minGap: 6, dropSecondary: narrow });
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

  // Stratosphere sulfate aerosol veil + shimmering scattering particles (Halton Float32Array)
  if (vol.veilOpacity > 0.01) {
    const vg = ctx.createLinearGradient(0, stratoY, 0, tropoY);
    vg.addColorStop(0, `rgba(186, 200, 218, ${(vol.veilOpacity * 0.90).toFixed(3)})`);
    vg.addColorStop(1, `rgba(148, 163, 184, ${(vol.veilOpacity * 0.22).toFixed(3)})`);
    ctx.fillStyle = vg;
    ctx.fillRect(x + 12, stratoY, w - 24, tropoY - stratoY);
    const nAero = Math.round(AERO_N * Math.min(1, vol.veilOpacity * 2.2));
    ctx.fillStyle = isDark ? 'rgba(226, 232, 240, 0.55)' : 'rgba(71, 85, 105, 0.45)';
    for (let i = 0; i < nAero; i += 1) {
      const drift = state.playing ? (timeSec * 0.04) : 0;
      const ax = x + 16 + ((aeroSeeds[i * 2] + drift) % 1) * (w - 32);
      const ay = stratoY + 6 + aeroSeeds[i * 2 + 1] * (tropoY - stratoY - 12);
      ctx.fillRect(ax, ay, 2.2, 2.2);
    }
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

  // Multi-ridge sculpted FBM stratovolcano silhouette + glowing caldera + soft FBM plume
  ctx.save();
  const baseSpan = w * 0.22;
  const mg = ctx.createLinearGradient(0, peakY, 0, groundY);
  mg.addColorStop(0, isDark ? '#64748b' : '#64748b');
  mg.addColorStop(0.45, isDark ? '#334155' : '#475569');
  mg.addColorStop(1, isDark ? '#1e293b' : '#334155');
  ctx.fillStyle = mg;
  ctx.beginPath();
  ctx.moveTo(vx - baseSpan, groundY);
  ctx.bezierCurveTo(vx - baseSpan * 0.56, groundY - h * 0.06, vx - 34, peakY + h * 0.08, vx - 14, peakY);
  ctx.lineTo(vx - 6, peakY + 5);
  ctx.lineTo(vx + 6, peakY + 5);
  ctx.lineTo(vx + 14, peakY);
  ctx.bezierCurveTo(vx + 36, peakY + h * 0.09, vx + baseSpan * 0.58, groundY - h * 0.05, vx + baseSpan, groundY);
  ctx.closePath();
  ctx.fill();

  // Warm caldera glow at crater
  const cGlow = ctx.createRadialGradient(vx, peakY + 2, 1, vx, peakY + 2, 22);
  cGlow.addColorStop(0, 'rgba(251, 146, 60, 0.90)');
  cGlow.addColorStop(1, 'rgba(239, 68, 68, 0.0)');
  ctx.fillStyle = cGlow;
  ctx.beginPath(); ctx.arc(vx, peakY + 2, 22, 0, Math.PI * 2); ctx.fill();

  // Soft layered FBM eruption plume reaching stratosphere
  const plumeAlpha = Math.max(0.22, Math.min(0.86, state.so2Mt / 35));
  const sway = state.playing ? Math.sin(timeSec * 2.5) * 6 : 0;
  const stamp = getSoftCloudStamp();
  if (stamp && typeof ctx.drawImage === 'function') {
    for (let i = 0; i < 16; i += 1) {
      const f = i / 15;
      const spreadX = f > 0.65 ? ((i % 2 === 0 ? -1 : 1) * (f - 0.60) * 260) : ((i % 3 - 1) * 14 * f);
      const px = vx + sway * f + spreadX;
      const py = peakY - f * (peakY - stratoY - 8);
      const pw = 36 + f * (f > 0.65 ? 95 : 44);
      const ph = 28 + f * 26;
      ctx.globalAlpha = plumeAlpha * (f > 0.72 ? 0.52 : 0.66);
      ctx.drawImage(stamp, px - pw * 0.5, py - ph * 0.5, pw, ph);
    }
  } else {
    const pg = ctx.createLinearGradient(vx, peakY, vx, stratoY);
    pg.addColorStop(0, `rgba(239, 68, 68, ${(plumeAlpha * 0.65).toFixed(2)})`);
    pg.addColorStop(1, `rgba(203, 213, 225, ${(plumeAlpha * 0.72).toFixed(2)})`);
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.moveTo(vx - 12, peakY + 2);
    ctx.bezierCurveTo(vx - 26, peakY - 40, vx - 70 + sway, stratoY + 30, vx - 105 + sway, stratoY + 8);
    ctx.lineTo(vx + 115 + sway, stratoY + 8);
    ctx.bezierCurveTo(vx + 65 + sway, stratoY + 30, vx + 26, peakY - 40, vx + 12, peakY + 2);
    ctx.closePath();
    ctx.fill();
  }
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
  if (state.volcanoGuess === 'cool' || state.volcanoGuess === 'warm') {
    const ok = state.volcanoGuess === 'cool';
    const msg = ok
      ? `ทายถูก! ละอองซัลเฟตสะท้อนแสง → เย็นลง (${vol.deltaTC}°C)`
      : `เฉลย: โลกเย็นลง (${vol.deltaTC}°C) จากละอองซัลเฟตสะท้อนแสง`;
    queue.push({
      text: msg,
      sx: x + 20,
      sy: stratoY - 32,
      priority: 1,
      opts: { fontSize: w < 520 ? 10 : 11.2, tier: 'primary', align: 'left', color: ok ? '#34d399' : '#fbbf24', haloColor: '#060b19e6' }
    });
  }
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

  if (tec.mode === 'modern') {
    const mapW = Math.min(w - 32, (h - 68) * 1.88);
    const mapH = Math.min(h - 68, mapW / 1.88);
    const mapRect = { x: x + (w - mapW) * 0.5, y: y + 32, w: mapW, h: mapH };
    const worldMap = drawWorldBasemap(ctx, mapRect, { isDark, dpr: opts.dpr || 1, pad: 3 });
    if (worldMap.ready) {
      ctx.save();
      clipToProjectionSphere(ctx, worldMap.geoProj);
      tectonicFlowField.render(
        ctx,
        mapRect,
        (u, v) => {
          const lon = -180 + u * 360;
          const lat = 76 - v * 150;
          if (Math.abs(lat) > 64 || isPointOnWorldLand(lon, lat)) return { vx: 0, vy: 0, skip: true };
          if (lat < -46) return { vx: 0.088, vy: 0, speed: 0.72, warm: false };
          if (Math.abs(lat) < 16) return { vx: -0.075, vy: 0.008 * (lat > 0 ? 1 : -1), speed: 0.65, warm: true };
          const z = (Math.abs(lat) - 32) / 16;
          return { vx: z * 0.062, vy: 0, speed: 0.55, warm: z < 0 };
        },
        opts.dtSec || 0,
        {
          cacheKey: `tec2b:${Math.round(mapW)}x${Math.round(mapH)}`,
          preSteps: 9,
          lineWidth: 1.2,
          alpha: isDark ? 0.56 : 0.48,
          arrowStride: 42,
          toScreen: (u, v) => {
            const p = worldMap.geoProj.project(-180 + u * 360, 76 - v * 150);
            return { x: p.x, y: p.y, valid: p.valid };
          },
          colorFn: (smp, _sp, a) => smp.warm
            ? (isDark ? `rgba(252,165,165,${a.toFixed(3)})` : `rgba(220,38,38,${a.toFixed(3)})`)
            : (isDark ? `rgba(125,211,252,${a.toFixed(3)})` : `rgba(29,78,216,${a.toFixed(3)})`)
        }
      );
      ctx.restore();
      const queue = [
        { text: tec.titleTh, sx: x + w * 0.5, sy: y + 16, priority: 1, opts: { fontSize: 12.5, tier: 'primary' } },
        { text: `ความแห้งแล้งใจกลางทวีป ${tec.interiorAridityPct}% • การถ่ายเทความร้อนมหาสมุทร ${tec.oceanHeatTransportPct}%`, sx: x + w * 0.5, sy: mapRect.y + mapRect.h + 18, priority: 1, opts: { fontSize: w < 600 ? 10 : 11.5, tier: 'primary' } }
      ];
      flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 4, maxY: y + h - 4 }, { isDark, palette: pal, minGap: 6, dropSecondary: false });
      return { tec, droppedLabels: 0, pillRects: 0 };
    }
  }

  // Ocean disc (Pangaea mode OR Node fallback when TopoJSON not loaded)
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
    // Organic FBM coastline Pangaea supercontinent + arid interior + mountain spine
    ctx.fillStyle = '#059669';
    ctx.beginPath();
    const steps = 48;
    for (let i = 0; i <= steps; i += 1) {
      const th = (i / steps) * Math.PI * 2;
      const wob = 1 + Math.sin(th * 3 + 0.4) * 0.12 + Math.cos(th * 5 - 0.8) * 0.08 + Math.sin(th * 7) * 0.04;
      const px = cx + r * (0.04 + Math.cos(th) * 0.48 * wob);
      const py = cy + r * (Math.sin(th) * 0.66 * wob);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.02, cy + r * 0.02, r * 0.29, r * 0.42, -0.15, 0, Math.PI * 2);
    ctx.fill();
    // Panthalassa ocean current ring strictly outside Pangaea
    ctx.strokeStyle = isDark ? 'rgba(125, 211, 252, 0.62)' : 'rgba(224, 242, 254, 0.82)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.82, r * 0.84, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    // Dispersed modern continents fallback (Node)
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

function render2CSunspotAndPaleo(ctx, stageRect, state, timeSec, opts) {
  const isDark = opts.isDark !== false;
  const pal = getCleanLabelColors(isDark);
  const sol = computeSolarCycleState({ sunspotNumber: state.sunspotNumber ?? 95, maunderMode: state.maunderMode });
  const proxy = computePaleoProxyState({ proxyType: state.paleoProxy || 'ice-core', sampleKyr: state.paleoKyr ?? 20 });
  const { x, y, w, h } = stageRect;
  const narrow = w < 640;
  const anim = state.playing ? timeSec : 0.25;

  // Layout: split horizontally on desktop, vertically stacked on portrait mobile
  const sunBox = narrow
    ? { x: x + 12, y: y + 24, w: w - 24, h: h * 0.42 }
    : { x: x + 16, y: y + 26, w: w * 0.42, h: h - 42 };
  const paleoBox = narrow
    ? { x: x + 12, y: sunBox.y + sunBox.h + 12, w: w - 24, h: h * 0.47 }
    : { x: sunBox.x + sunBox.w + 18, y: y + 26, w: x + w - (sunBox.x + sunBox.w + 34), h: h - 42 };

  // --- LEFT: Procedural Solar Photosphere + Sunspots + Faculae + Forcing Comparison Bar ---
  const sunCx = sunBox.x + sunBox.w * 0.5;
  const sunR = narrow
    ? Math.max(36, Math.min(sunBox.w * 0.34, sunBox.h * 0.30))
    : Math.max(36, Math.min(sunBox.w * 0.30, sunBox.h * 0.25));
  const sunCy = sunBox.y + sunR + (narrow ? 12 : 6);
  ctx.save();
  const sHalo = ctx.createRadialGradient(sunCx, sunCy, sunR * 0.72, sunCx, sunCy, sunR * 1.38);
  sHalo.addColorStop(0, 'rgba(251, 146, 60, 0.52)');
  sHalo.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = sHalo;
  ctx.beginPath(); ctx.arc(sunCx, sunCy, sunR * 1.38, 0, Math.PI * 2); ctx.fill();

  const sBody = ctx.createRadialGradient(sunCx - sunR * 0.16, sunCy - sunR * 0.16, sunR * 0.08, sunCx, sunCy, sunR);
  sBody.addColorStop(0, '#fef08a');
  sBody.addColorStop(0.58, '#f59e0b');
  sBody.addColorStop(0.88, '#ea580c');
  sBody.addColorStop(1, '#9a3412');
  ctx.fillStyle = sBody;
  ctx.beginPath(); ctx.arc(sunCx, sunCy, sunR, 0, Math.PI * 2); ctx.fill();

  // Clip granulation, bright faculae & dark sunspot pairs (umbra/penumbra) strictly inside photosphere
  ctx.save();
  ctx.beginPath(); ctx.arc(sunCx, sunCy, sunR - 1, 0, Math.PI * 2); ctx.clip();
  const nPairs = Math.round((sol.sunspotNumber / 220) * 14);
  for (let i = 0; i < nPairs; i += 1) {
    const lon = (((i * 0.6180339887) + anim * 0.04) % 1) * 1.6 - 0.8;
    const lat = (i % 2 === 0 ? 1 : -1) * (0.20 + ((i * 0.37) % 1) * 0.28);
    const sx = sunCx + lon * sunR * 0.88;
    const sy = sunCy + lat * sunR * 0.82;
    const spR = 3.2 + (i % 3) * 1.9;
    // Bright faculae ring around active region
    ctx.fillStyle = 'rgba(254, 249, 195, 0.55)';
    ctx.beginPath(); ctx.ellipse(sx, sy, spR * 2.1, spR * 1.4, 0, 0, Math.PI * 2); ctx.fill();
    // Penumbra
    ctx.fillStyle = '#9a3412';
    ctx.beginPath(); ctx.ellipse(sx, sy, spR * 1.25, spR * 1.0, 0.2, 0, Math.PI * 2); ctx.fill();
    // Umbra core
    ctx.fillStyle = '#29150e';
    ctx.beginPath(); ctx.ellipse(sx, sy, spR * 0.62, spR * 0.52, 0.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // Honest 0-based forcing comparison bar (Solar swing ~0.15 W/m² vs Anthropogenic GHG +2.72 W/m²)
  const barTop = sunCy + sunR + (narrow ? 18 : 22);
  const barW = Math.max(96, sunBox.w - 40);
  const barX = sunBox.x + 20;
  const maxF = 3.0;
  const solW = Math.max(3, (Math.abs(sol.solarForcingWm2) / maxF) * barW);
  const ghgW = (sol.anthroForcingWm2 / maxF) * barW;
  ctx.fillStyle = isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.10)';
  ctx.fillRect(barX, barTop, barW, 13);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(barX, barTop, solW, 13);
  ctx.fillStyle = isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.10)';
  ctx.fillRect(barX, barTop + 30, barW, 13);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(barX, barTop + 30, ghgW, 13);
  ctx.restore();

  // --- RIGHT: Paleoclimate Proxy Specimen + Synced 800 kyr Ice-Core Curve ---
  const chartH = Math.min(120, paleoBox.h * 0.44);
  const specH = Math.max(66, paleoBox.h - chartH - 36);
  const specY = paleoBox.y + 8;

  ctx.save();
  if (proxy.proxyType === 'ice-core') {
    // Translucent stratified polar ice core with trapped ancient gas bubbles
    const coreX = paleoBox.x + 24;
    const coreW = paleoBox.w - 48;
    const coreH = Math.min(54, specH * 0.68);
    const cy0 = specY + (specH - coreH) * 0.5;
    const cg = ctx.createLinearGradient(0, cy0, 0, cy0 + coreH);
    cg.addColorStop(0, isDark ? '#bae6fd' : '#e0f2fe');
    cg.addColorStop(0.5, isDark ? '#38bdf8' : '#7dd3fc');
    cg.addColorStop(1, isDark ? '#0284c7' : '#38bdf8');
    ctx.fillStyle = cg;
    ctx.fillRect(coreX, cy0, coreW, coreH);
    // Annual snow compaction strata bands
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.2;
    for (let i = 1; i < 16; i += 1) {
      const lx = coreX + (i / 16) * coreW;
      ctx.beginPath(); ctx.moveTo(lx, cy0 + 2); ctx.lineTo(lx - 4, cy0 + coreH - 2); ctx.stroke();
    }
    // Trapped ancient CO2 air bubbles (Halton-like offsets)
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    for (let i = 0; i < 36; i += 1) {
      const bx = coreX + 6 + ((i * 0.6180339887) % 1) * (coreW - 12);
      const by = cy0 + 6 + ((i * 0.7548776662) % 1) * (coreH - 12);
      ctx.beginPath(); ctx.arc(bx, by, 1.4 + (i % 3) * 0.8, 0, Math.PI * 2); ctx.fill();
    }
    // Live sample marker along 0..800 kyr ice core
    const mx = coreX + (proxy.sampleKyr / 800) * coreW;
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(mx, cy0 - 6); ctx.lineTo(mx, cy0 + coreH + 6); ctx.stroke();
  } else if (proxy.proxyType === 'tree-rings') {
    // Organic wood cross-section with irregular alternating wide/narrow growth rings
    const rCx = paleoBox.x + paleoBox.w * 0.5;
    const rCy = specY + specH * 0.52;
    const maxR = Math.min(paleoBox.w * 0.28, specH * 0.46);
    ctx.fillStyle = '#78350f';
    ctx.beginPath(); ctx.ellipse(rCx, rCy, maxR * 1.12, maxR, 0.08, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d6a46f';
    ctx.beginPath(); ctx.ellipse(rCx, rCy, maxR * 1.01, maxR * 0.90, 0.08, 0, Math.PI * 2); ctx.fill();
    for (let k = 1; k <= 10; k += 1) {
      const f = k / 11;
      const wetBoost = (k % 3 === 0 ? 0.04 : -0.02) + (proxy.ringWidthMm - 2.0) * 0.015;
      ctx.strokeStyle = k % 2 === 0 ? '#92400e' : '#b45309';
      ctx.lineWidth = k === Math.round(3 + (proxy.sampleKyr / 800) * 7) ? 2.8 : 1.3;
      ctx.beginPath();
      ctx.ellipse(rCx, rCy, maxR * (f + wetBoost), maxR * (f + wetBoost) * 0.88, 0.08, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    // Marine coral band & multi-chambered foraminifera sediment core
    const cCx = paleoBox.x + paleoBox.w * 0.34;
    const cCy = specY + specH * 0.54;
    const cr = Math.min(44, specH * 0.40);
    for (let b = 6; b >= 1; b -= 1) {
      ctx.fillStyle = b % 2 === 0 ? '#fb7185' : '#fde68a';
      ctx.beginPath(); ctx.arc(cCx, cCy + 10, cr * (b / 6), Math.PI, 0); ctx.closePath(); ctx.fill();
    }
    // Multi-chambered calcareous foraminifera microfossil silhouette
    const fCx = paleoBox.x + paleoBox.w * 0.68;
    const fCy = specY + specH * 0.52;
    ctx.fillStyle = isDark ? '#e2e8f0' : '#94a3b8';
    const chambers = [[-14, 4, 8], [-4, -8, 10], [10, -6, 12], [10, 9, 10], [-2, 10, 8]];
    for (const [ox, oy, rr] of chambers) {
      ctx.beginPath(); ctx.arc(fCx + ox, fCy + oy, rr, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = isDark ? '#334155' : '#475569'; ctx.lineWidth = 1.2; ctx.stroke();
    }
  }

  // Synced 800 kyr CO2 (emerald) & Temperature (amber) dual curve
  const ser = computeIceCore800KyrSeries(80);
  const cx0 = paleoBox.x + 36;
  const cw = Math.max(80, paleoBox.w - 74);
  const cyTop = specY + specH + 18;
  const ch = Math.max(48, chartH - 12);
  ctx.fillStyle = isDark ? 'rgba(9,17,30,0.58)' : 'rgba(241,245,249,0.75)';
  ctx.fillRect(cx0, cyTop, cw, ch);
  ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.22)' : 'rgba(15,23,42,0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx0, cyTop, cw, ch);

  // Left (CO2 ppm) & Right (ΔT °C) Y-axis ticks
  ctx.font = '500 9px Sarabun, sans-serif';
  ctx.textAlign = 'right';
  for (const v of [160, 235, 310]) {
    const gy = cyTop + ch - ((v - 160) / 150) * ch;
    ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)';
    ctx.beginPath(); ctx.moveTo(cx0, gy); ctx.lineTo(cx0 + cw, gy); ctx.stroke();
    ctx.fillStyle = isDark ? '#6ee7b7' : '#047857';
    ctx.fillText(`${v}`, cx0 - 4, gy + 3);
  }
  ctx.textAlign = 'left';
  for (const dt of [-10, -3, 4]) {
    const gy = cyTop + ch - ((dt + 10) / 14) * ch;
    ctx.fillStyle = isDark ? '#fbbf24' : '#b45309';
    ctx.fillText(`${dt > 0 ? '+' : ''}${dt}°C`, cx0 + cw + 4, gy + 3);
  }

  // CO2 curve (160..310 ppm headroom >=10%)
  ctx.strokeStyle = '#34d399'; ctx.lineWidth = 2.0;
  ctx.beginPath();
  ser.forEach((p, i) => {
    const px = cx0 + (p.kyr / 800) * cw;
    const py = cyTop + ch - ((p.co2Ppm - 160) / 150) * ch;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  // ΔT curve (-10..+4 °C)
  ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 1.8;
  ctx.beginPath();
  ser.forEach((p, i) => {
    const px = cx0 + (p.kyr / 800) * cw;
    const py = cyTop + ch - ((p.deltaTC + 10) / 14) * ch;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  // Sample vertical cursor
  const curX = cx0 + (proxy.sampleKyr / 800) * cw;
  ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(curX, cyTop); ctx.lineTo(curX, cyTop + ch); ctx.stroke();
  ctx.restore();

  const fs = narrow ? 9.5 : 10.6;
  const queue = [
    { text: sol.summaryTh, sx: x + w * 0.5, sy: y + 12, priority: 1, opts: { fontSize: narrow ? 8.8 : 10.8, tier: 'primary' } },
    { text: `ดวงอาทิตย์: ${sol.solarForcingWm2 >= 0 ? '+' : ''}${sol.solarForcingWm2} W/m² (แกว่ง ~${sol.tsiSwingPct}%)`, sx: barX, sy: barTop - 7, priority: 1, opts: { fontSize: fs - 0.6, align: 'left', tier: 'primary' } },
    { text: `แก๊สเรือนกระจกยุคใหม่: +${sol.anthroForcingWm2} W/m²`, sx: barX, sy: barTop + 23, priority: 1, opts: { color: isDark ? '#fca5a5' : '#b91c1c', fontSize: fs - 0.6, align: 'left', tier: 'primary' } },
    { text: proxy.eraTh, sx: paleoBox.x + paleoBox.w * 0.5, sy: specY + 6, priority: 1, opts: { fontSize: fs, tier: 'primary' } },
    { text: `CO₂ ${proxy.co2Ppm} ppm (เขียว) • ΔT ${proxy.deltaTC >= 0 ? '+' : ''}${proxy.deltaTC}°C (ส้ม) • 0–800 พันปีก่อน`, sx: cx0 + cw * 0.5, sy: cyTop + ch + 13, priority: 1, opts: { fontSize: narrow ? 8.8 : 9.8, tier: 'primary' } }
  ];
  flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 2, maxY: y + h - 2 }, { isDark, palette: pal, minGap: 4, dropSecondary: narrow });
  return { sol, proxy, droppedLabels: 0, pillRects: 0 };
}

export function renderMode2Milankovitch(ctx, stageRect, state, camera3d, timeSec, opts = {}) {
  if (state.mode2SubView === '2C') {
    return render2CSunspotAndPaleo(ctx, stageRect, state, timeSec, opts);
  }
  if (state.mode2SubView === '2B') {
    if (state.mode2BFocus === 'tectonic') {
      return render2BTectonic(ctx, stageRect, state, opts);
    }
    return render2BVolcano(ctx, stageRect, state, timeSec, opts);
  }
  return render2AMilankovitch(ctx, stageRect, state, camera3d, timeSec, opts);
}
