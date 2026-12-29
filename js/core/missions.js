/**
 * 8 Auto-Graded Climate Change Missions (2 per Mode across Modes 1–4)
 * Pure ES Module (zero DOM/Canvas imports).
 */

import { computeEnergyBudget } from './physics-energy-budget.js??v=28';
import { computeMilankovitchState, computeVolcanoImpact } from './physics-milankovitch.js??v=28';
import { computeFeedbackSystem, computeCloudRadiativeEffect } from './physics-feedbacks.js??v=28';
import { computeScenarioAtYear, computeSeaLevelRise } from './physics-scenarios-slr.js??v=28';

export function canUnlockMissionSolve({ attempts = 0, hintViewed = false } = {}) {
  return Boolean(Number(attempts) >= 1 || hintViewed);
}

export const LAB_MISSIONS = [
  {
    id: 'm1_no_ghg',
    titleTh: '1. พิสูจน์โลกไร้แก๊สเรือนกระจก',
    goalTh: 'ปิดปรากฏการณ์เรือนกระจกเพื่อดูอุณหภูมิสมดุลของโลกไร้บรรยากาศเรือนกระจก (~ −18 °C)',
    hintTh: 'ไปที่มุมมอง “งบประมาณ 100 หน่วย” แล้วปิดสวิตช์ “เปิดปรากฏการณ์เรือนกระจก”',
    solveExplanationTh: 'เมื่อปิดปรากฏการณ์เรือนกระจก (ε = 0) จะไม่มีการแผ่รังสีอินฟราเรดย้อนกลับสู่ผิวโลก อุณหภูมิสมดุลจึงลดจาก +15 °C ลงเหลือราว −18 °C',
    solvePatch: { activeMode: 'mode1', mode1SubView: '1A', ghgEnabled: false, co2Ppm: 280, cloudCoverPct: 50, surfaceAlbedo: 0.073, aerosolPct: 15 },
    checks: (s) => {
      const b = computeEnergyBudget(s);
      return [
        { label: 'อยู่ในโหมดสมดุลพลังงาน 100 หน่วย', pass: s.activeMode === 'mode1' },
        { label: 'ปิดปรากฏการณ์เรือนกระจก (ε = 0)', pass: !b.ghgEnabled },
        { label: 'อุณหภูมิผิวลดลงต่ำกว่า −15 °C', pass: b.tsC <= -15 }
      ];
    }
  },
  {
    id: 'm2_high_albedo',
    titleTh: '2. ยุคโลกลูกบอลหิมะ (อัลบีโดสูง)',
    goalTh: 'เพิ่มค่าอัลบีโดพื้นผิวจนพลังงานสะท้อนรวมเกิน 45 หน่วย',
    hintTh: 'เลื่อนสไลเดอร์ “อัลบีโดพื้นผิวโลก” ขึ้นไปใกล้ 0.65–0.85 หรือเพิ่มปริมาณเมฆ',
    solveExplanationTh: 'อัลบีโดสูง (0.72) ทำให้พื้นผิวสะท้อนรังสีคลื่นสั้นกลับสู่อวกาศมากขึ้น พลังงานสะท้อนรวมจึงเกิน 45 หน่วยและโลกเย็นตัวลง',
    solvePatch: { activeMode: 'mode1', mode1SubView: '1A', ghgEnabled: true, surfaceAlbedo: 0.72, cloudCoverPct: 60 },
    checks: (s) => {
      const b = computeEnergyBudget(s);
      return [
        { label: 'เปิดปรากฏการณ์เรือนกระจก', pass: b.ghgEnabled },
        { label: 'อัลบีโดพื้นผิว ≥ 0.50', pass: s.surfaceAlbedo >= 0.50 },
        { label: 'รังสีสะท้อนรวม ≥ 45 หน่วย', pass: b.reflectedTotal >= 45 }
      ];
    }
  },
  {
    id: 'm3_vega_summer',
    titleTh: '3. แกนโลกส่ายชี้ดาวเวกา (ฤดูกาลสุดขั้ว)',
    goalTh: 'หมุนการส่ายแกนโลกชี้ดาวเวกา (150°–210°) และเพิ่มมุมเอียงแกนโลก ≥ 24° เพื่อสังเกตฤดูร้อนแรงขึ้นและฤดูหนาวซีกเหนือรุนแรงขึ้น',
    hintTh: 'เข้าแท็บ “มิลานโควิตช์” แล้วปรับมุมส่าย ~180° พร้อมมุมเอียง ≥ 24.0°',
    solveExplanationTh: 'เมื่อแกนโลกส่ายชี้ดาวเวกา (180°) ร่วมกับความรีวงโคจรสูงและแกนเอียง 24.5° รังสีฤดูร้อนที่ 65°N พุ่งสูงเกิน 510 W/m² ทำให้ฤดูกาลสุดขั้วขึ้น',
    solvePatch: { activeMode: 'mode2', mode2SubView: '2A', eccentricity: 0.048, obliquityDeg: 24.5, precessionDeg: 180 },
    checks: (s) => {
      const m = computeMilankovitchState(s);
      return [
        { label: 'อยู่ในโหมดมิลานโควิตช์ 3 มิติ', pass: s.activeMode === 'mode2' && s.mode2SubView === '2A' },
        { label: 'แกนโลกส่ายชี้ใกล้ดาวเวกา (150°–210°)', pass: s.precessionDeg >= 150 && s.precessionDeg <= 210 },
        { label: 'รังสีฤดูร้อน 65°N ≥ 510 W/m²', pass: m.insolation65N >= 510 }
      ];
    }
  },
  {
    id: 'm4_volcano_cooling',
    titleTh: '4. ภูเขาไฟปินาตูโบพ่น SO₂ ลดอุณหภูมิ',
    goalTh: 'ตั้งค่าพ่น SO₂ ≥ 20 Mt ในช่วงปีที่ 0.5–2.5 เพื่อสังเกตการเย็นตัว ≥ 0.4 °C',
    hintTh: 'เข้าแท็บ “มิลานโควิตช์” → “ภูเขาไฟ & ทวีปเลื่อน” แล้วปรับ SO₂ ≥ 20 Mt และเวลาปีที่ ~1.1',
    solveExplanationTh: 'แก๊ส SO₂ จากภูเขาไฟเปลี่ยนเป็นละอองซัลเฟตในชั้นสตราโตสเฟียร์ สะท้อนแสงอาทิตย์กลับอวกาศ ทำให้อุณหภูมิเฉลี่ยโลกลดลงราว 0.4–0.6 °C นาน 1–3 ปี',
    solvePatch: { activeMode: 'mode2', mode2SubView: '2B', mode2BFocus: 'volcano', so2Mt: 24, volcanoYear: 1.1 },
    checks: (s) => {
      const v = computeVolcanoImpact({ so2Mt: s.so2Mt, yearsSinceEruption: s.volcanoYear });
      return [
        { label: 'เปิดหน้าภูเขาไฟ & ทวีปเลื่อน', pass: s.activeMode === 'mode2' && s.mode2SubView === '2B' && s.mode2BFocus === 'volcano' },
        { label: 'ปล่อยแก๊ส SO₂ ≥ 20 Mt', pass: v.so2Mt >= 20 },
        { label: 'อุณหภูมิเฉลี่ยลดลง ≤ −0.4 °C', pass: v.deltaTC <= -0.4 }
      ];
    }
  },
  {
    id: 'm5_feedback_amp',
    titleTh: '5. รวมพลังวงจรป้อนกลับเสริม ≥ 2×',
    goalTh: 'เปิดวงจรน้ำแข็ง–อัลบีโด ไอน้ำ และเพอร์มาฟรอสต์ครบทั้ง 3 เพื่อขยายอุณหภูมิ ΔT ≥ 2.0 เท่าเทียบกับ Planck อย่างเดียว',
    hintTh: 'เข้าแท็บ “วงจรป้อนกลับ” → “น้ำแข็ง ไอน้ำ & เพอร์มาฟรอสต์” แล้วเปิดสวิตช์เสริมทั้ง 3 พร้อมดันค่าตัวคูณขึ้น',
    solveExplanationTh: 'วงจรป้อนกลับบวกทั้ง 3 (น้ำแข็ง–อัลบีโด, ไอน้ำ, เพอร์มาฟรอสต์) ช่วยขยายแรงกระตุ้นเริ่มต้น ทำให้ ΔT สูงกว่าการตอบสนองแบบ Planck อย่างเดียวเกิน 2 เท่า',
    solvePatch: {
      activeMode: 'mode3', mode3SubView: '3A',
      enablePlanck: true, enableIceAlbedo: true, enableWaterVapor: true, enablePermafrost: true,
      iceAlbedoGain: 0.50, waterVaporGain: 1.25, permafrostGain: 0.25, lowCloudPct: 45, highCirrusPct: 35
    },
    checks: (s) => {
      const fb = computeFeedbackSystem(s);
      return [
        { label: 'เปิดมุมมอง 3A วงจรป้อนกลับ', pass: s.activeMode === 'mode3' && s.mode3SubView === '3A' },
        { label: 'เปิดวงจรเสริมครบ (น้ำแข็ง + ไอน้ำ + เพอร์มาฟรอสต์)', pass: s.enableIceAlbedo !== false && s.enableWaterVapor !== false && s.enablePermafrost !== false },
        { label: 'ตัวคูณขยาย (Gain Factor) ≥ 2.0×', pass: fb.gainFactor >= 2.0 }
      ];
    }
  },
  {
    id: 'm6_cloud_cooling',
    titleTh: '6. พิสูจน์เมฆชั้นต่ำช่วยลดอุณหภูมิโลก',
    goalTh: 'เปรียบเทียบเมฆชั้นต่ำกับเมฆเซอร์รัสโดยเพิ่มเมฆชั้นต่ำ ≥ 75% และลดเมฆสูง ≤ 15% ให้ผลสุทธิติดลบ (เย็นลง)',
    hintTh: 'เข้าแท็บ “วงจรป้อนกลับ” → “เมฆชั้นต่ำ vs เมฆสูง” แล้วเพิ่มเมฆต่ำ ≥ 75% และลดเมฆสูง ≤ 15%',
    solveExplanationTh: 'เมฆชั้นต่ำหนาแน่นมีอัลบีโดสูงจึงสะท้อนแสงอาทิตย์ได้มาก เมื่อเทียบกับเมฆสูงเซอร์รัสที่บางกว่า ทำให้ผลรังสีสุทธิของเมฆเป็นลบ (เย็นลง)',
    solvePatch: { activeMode: 'mode3', mode3SubView: '3B', lowCloudPct: 80, highCirrusPct: 10 },
    checks: (s) => {
      const c = computeCloudRadiativeEffect({ lowCloudPct: s.lowCloudPct, highCirrusPct: s.highCirrusPct });
      return [
        { label: 'เปิดมุมมอง 3B เมฆต่ำ vs เมฆสูง', pass: s.activeMode === 'mode3' && s.mode3SubView === '3B' },
        { label: 'เมฆต่ำ ≥ 75% และเมฆสูง ≤ 15%', pass: s.lowCloudPct >= 75 && s.highCirrusPct <= 15 },
        { label: 'รังสีสุทธิของเมฆเป็นลบ (≤ −0.8 W/m²)', pass: c.combinedNetWm2 <= -0.8 }
      ];
    }
  },
  {
    id: 'm7_archimedes_slr',
    titleTh: '7. พิสูจน์น้ำแข็งทะเล vs พืดน้ำแข็งบก',
    goalTh: 'ละลายน้ำแข็งทะเล ≥ 80% (ระดับน้ำ +0.0 mm) แล้วละลายพืดน้ำแข็งบนแผ่นดิน ≥ 40% (≥ 640 mm) เพื่อยืนยันตัวการหลักที่ทำให้น้ำทะเลสูงขึ้น',
    hintTh: 'เข้าแท็บ “อนาคต & ระดับน้ำ” → “อาร์คิมิดีส & อ่าวไทย” แล้วเลื่อนน้ำแข็งทะเล ≥ 80% และพืดน้ำแข็งบก ≥ 40%',
    solveExplanationTh: 'ตามหลักอาร์คิมิดีส น้ำแข็งทะเลที่ลอยอยู่แทนที่น้ำเท่ามวลของตนจึงเพิ่มระดับน้ำ 0.0 mm ส่วนพืดน้ำแข็งบนแผ่นดินละลายไหลลงทะเลจึงดันระดับน้ำสูงขึ้นจริง',
    solvePatch: { activeMode: 'mode4', mode4SubView: '4B', seaIceMeltPct: 90, landIceMeltPct: 45 },
    checks: (s) => {
      const sc = computeScenarioAtYear(s);
      const slr = computeSeaLevelRise({ seaIceMeltPct: s.seaIceMeltPct, landIceMeltPct: s.landIceMeltPct, deltaTC: sc.deltaTC });
      return [
        { label: 'เปิดมุมมอง 4B อาร์คิมิดีส & อ่าวไทย', pass: s.activeMode === 'mode4' && s.mode4SubView === '4B' },
        { label: 'ละลายน้ำแข็งทะเล ≥ 80% (เพิ่มตรง = 0.0 mm)', pass: s.seaIceMeltPct >= 80 && slr.seaIceContributionMm === 0 },
        { label: 'พืดน้ำแข็งบนบกดันระดับน้ำ ≥ 640 mm', pass: slr.landIceContributionMm >= 640 }
      ];
    }
  },
  {
    id: 'm8_paris_15c',
    titleTh: '8. จัดนโยบายคุมอุณหภูมิปี 2100 ≤ +1.5 °C',
    goalTh: 'เลือก “กำหนดนโยบายเอง” ที่ปี ค.ศ. 2100 แล้วลดการปล่อยแก๊สเรือนกระจกและเพิ่มป่าไม้จน ΔT ≤ +1.5 °C',
    hintTh: 'เข้าแท็บ “อนาคต & ระดับน้ำ” → “ฉากทัศน์ & ปะการัง/pH” เลือก “กำหนดนโยบายเอง” ตั้งปี 2100 แล้วเพิ่มการลดปล่อย ≥ 80% และพื้นที่ป่า ≥ 60%',
    solveExplanationTh: 'การลดการปล่อยแก๊สเรือนกระจกร่วมกับการเพิ่มแหล่งดูดซับคาร์บอนจากป่าไม้ ช่วยกดแรงกระตุ้นรังสีสุทธิให้ ΔT ปี 2100 ไม่เกิน +1.5 °C',
    solvePatch: { activeMode: 'mode4', mode4SubView: '4A', scenarioId: 'custom', year: 2100, emissionCutPct: 90, forestSinkPct: 75 },
    checks: (s) => {
      const sc = computeScenarioAtYear(s);
      return [
        { label: 'เลือกฉากทัศน์ “กำหนดนโยบายเอง” ที่ปี 2100', pass: s.activeMode === 'mode4' && s.mode4SubView === '4A' && s.scenarioId === 'custom' && s.year === 2100 },
        { label: 'ลดการปล่อยแก๊ส ≥ 80% และป่าไม้ ≥ 60%', pass: (s.emissionCutPct ?? 0) >= 80 && (s.forestSinkPct ?? 0) >= 60 },
        { label: 'อุณหภูมิเฉลี่ยปี 2100 ≤ +1.5 °C', pass: sc.deltaTC <= 1.5 }
      ];
    }
  }
];

export function evaluateMission(missionId, state) {
  const m = LAB_MISSIONS.find((x) => x.id === missionId);
  if (!m) return null;
  const results = m.checks(state);
  const passedCount = results.filter((r) => r.pass).length;
  return {
    mission: m,
    results,
    passedCount,
    totalCount: results.length,
    completed: passedCount === results.length
  };
}
