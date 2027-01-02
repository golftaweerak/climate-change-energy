/**
 * 12 Quick Study Scenarios covering all 8 Sub-views (1A..4B) & Dynamic Summary
 * Pure ES Module (zero DOM/Canvas imports).
 */

import { computeEnergyBudget } from './physics-energy-budget.js?v=49';
import { computeMilankovitchState, computeVolcanoImpact, computeTectonicClimate, computeSolarCycleState, computePaleoProxyState } from './physics-milankovitch.js?v=49';
import { computeFeedbackSystem, computeCloudRadiativeEffect } from './physics-feedbacks.js?v=49';
import { computeScenarioAtYear, computeSeaLevelRise } from './physics-scenarios-slr.js?v=49';

export const GLOSSARY_TERMS = {
  RadiativeForcing: {
    term: 'Radiative Forcing (W/m²)',
    titleTh: 'แรงกระตุ้นการแผ่รังสี',
    descTh: 'ผลต่างระหว่างพลังงานรังสีที่โลกได้รับกับที่แผ่ออกสู่อวกาศเมื่อเทียบกับยุคก่อนอุตสาหกรรม ค่าบวกทำให้โลกอุ่นขึ้น ค่าลบทำให้เย็นลง',
    formulaLatex: '\\Delta F = 5.35\\,\\ln\\!\\left(\\frac{C}{C_0}\\right)\\ \\mathrm{W/m^2}'
  },
  ECS: {
    term: 'ECS',
    titleTh: 'ความไวภูมิอากาศสมดุล',
    descTh: 'อุณหภูมิเฉลี่ยผิวโลกที่เพิ่มขึ้นในระยะยาวเมื่อความเข้มข้น CO₂ เพิ่มเป็น 2 เท่าและระบบเข้าสู่สมดุลใหม่ (ราว 3 °C)',
    formulaLatex: '\\Delta T_{\\mathrm{eq}} = \\frac{\\Delta F_{2\\times}}{-\\Sigma\\lambda} \\approx 3.0\\ ^\\circ\\mathrm{C}'
  },
  Albedo: {
    term: 'Albedo',
    titleTh: 'อัตราส่วนการสะท้อนแสง',
    descTh: 'สัดส่วนพลังงานแสงอาทิตย์ที่พื้นผิวสะท้อนกลับ (0 = ดูดกลืนหมด, 1 = สะท้อนหมด) หิมะ/น้ำแข็งมีอัลบีโดสูง ส่วนมหาสมุทรมีค่าต่ำ',
    formulaLatex: '\\alpha = \\frac{E_{\\mathrm{reflected}}}{E_{\\mathrm{incident}}},\\quad T_e = \\left[\\frac{S_0(1-\\alpha)}{4\\sigma}\\right]^{1/4}'
  },
  Precession: {
    term: 'Precession',
    titleTh: 'การส่ายของแกนโลก vs การส่ายเชิงภูมิอากาศ',
    descTh: 'การส่ายของแกนโลกเทียบดาวฤกษ์ (Axial Precession) มีคาบ ~25,800 ปี (ดาวเหนือ สลับกับ ดาวเวกา) ส่วนการส่ายเชิงภูมิอากาศ (Climatic Precession) เมื่อรวมการหมุนของจุดใกล้สุดดวงอาทิตย์จะมีคาบ ~21,700 ปี ซึ่งกำหนดคาบความเข้มรังสีฤดูร้อน 65°N',
    formulaLatex: 'T_{\\mathrm{axial}} \\approx 25.8\\ \\mathrm{kyr},\\quad T_{\\mathrm{clim}} \\approx 21.7\\ \\mathrm{kyr}'
  },
  ppm: {
    term: 'ppm',
    titleTh: 'ส่วนในล้านส่วน',
    descTh: 'หน่วยวัดความเข้มข้นแก๊สในบรรยากาศ เช่น CO₂ 420 ppm หมายถึงมีโมเลกุล CO₂ 420 โมเลกุลต่ออากาศ 1,000,000 โมเลกุล',
    formulaLatex: '1\\ \\mathrm{ppm} = \\frac{1}{10^6}\\ \\mathrm{mol/mol}'
  },
  OpticalWindow: {
    term: 'Optical Window',
    titleTh: 'หน้าต่างบรรยากาศ',
    descTh: 'ช่วงความยาวคลื่นที่บรรยากาศโปร่งใสและยอมให้รังสีผ่านได้ง่าย เช่น แสงที่ตามองเห็นและช่วงอินฟราเรด 8–12 µm',
    formulaLatex: '\\lambda_{\\mathrm{vis}} \\approx 0.4\\text{–}0.7\\ \\mu\\mathrm{m},\\quad \\lambda_{\\mathrm{IR}} \\approx 8\\text{–}12\\ \\mu\\mathrm{m}'
  },
  Permafrost: {
    term: 'Permafrost',
    titleTh: 'ชั้นดินเยือกแข็งคงตัว',
    descTh: 'ดินและตะกอนที่แช่แข็งต่อเนื่องนานกว่า 2 ปีในแถบอาร์กติก เมื่อละลายจะปล่อยแก๊ส CO₂ และ CH₄ เกิดป้อนกลับเสริมความร้อน',
    formulaLatex: 'T_{\\mathrm{soil}} \\le 0\\ ^\\circ\\mathrm{C}\\ (> 2\\ \\mathrm{yr}) \\implies \\mathrm{CH_4,\\ CO_2}\\uparrow'
  }
};

export const QUICK_SCENARIOS = [
  {
    id: 'preindustrial', mode: 'mode1', subView: '1A',
    titleTh: 'สมดุลก่อนยุคอุตสาหกรรม',
    descTh: 'CO₂ 280 ppm สมดุล 100 หน่วย (สะท้อน 30, ดูดกลืน 70, +15 °C)',
    patch: { activeMode: 'mode1', mode1SubView: '1A', co2Ppm: 280, ch4Ppb: 720, n2oPpb: 270, cloudCoverPct: 50, surfaceAlbedo: 0.073, aerosolPct: 15, waterVaporPct: 100, ghgEnabled: true }
  },
  {
    id: 'no-ghg', mode: 'mode1', subView: '1A',
    titleTh: 'โลกไร้แก๊สเรือนกระจก',
    descTh: 'ปิดปรากฏการณ์เรือนกระจก (ε = 0) อุณหภูมิลดเหลือราว −18 °C',
    patch: { activeMode: 'mode1', mode1SubView: '1A', ghgEnabled: false, co2Ppm: 280, cloudCoverPct: 50, surfaceAlbedo: 0.073, aerosolPct: 15 }
  },
  {
    id: 'high-co2', mode: 'mode1', subView: '1B',
    titleTh: 'แก๊สเรือนกระจกเข้มข้น (2×CO₂)',
    descTh: 'CO₂ 560 ppm เพิ่มการดูดกลืนและแผ่ย้อนกลับของคลื่นยาวอินฟราเรด',
    patch: { activeMode: 'mode1', mode1SubView: '1B', ghgEnabled: true, co2Ppm: 560, ch4Ppb: 1900, n2oPpb: 335, aerosolPct: 18 }
  },
  {
    id: 'aerosol-haze', mode: 'mode1', subView: '1B',
    titleTh: 'ละอองลอยหนาแน่น (สะท้อนคลื่นสั้น)',
    descTh: 'ละอองซัลเฟตและฝุ่น 75% สะท้อนแสงอาทิตย์กลับอวกาศ (ΔF ลบ)',
    patch: { activeMode: 'mode1', mode1SubView: '1B', ghgEnabled: true, co2Ppm: 360, ch4Ppb: 1200, aerosolPct: 75 }
  },
  {
    id: 'vega-precession', mode: 'mode2', subView: '2A',
    titleTh: 'แกนโลกส่ายชี้ดาวเวกา (180°)',
    descTh: 'ฤดูร้อนซีกเหนือใกล้ดวงอาทิตย์มากสุด รังสี 65°N สูงและฤดูกาลสุดขั้ว',
    patch: { activeMode: 'mode2', mode2SubView: '2A', eccentricity: 0.048, obliquityDeg: 24.4, precessionDeg: 180 }
  },
  {
    id: 'ice-age-orbit', mode: 'mode2', subView: '2A',
    titleTh: 'วงโคจรเอื้อต่อยุคน้ำแข็ง',
    descTh: 'มุมเอียงแกนต่ำ (22.1°) ชี้ดาวเหนือ ฤดูร้อนซีกเหนือเย็น หิมะสะสมข้ามปี',
    patch: { activeMode: 'mode2', mode2SubView: '2A', eccentricity: 0.045, obliquityDeg: 22.1, precessionDeg: 0 }
  },
  {
    id: 'pinatubo', mode: 'mode2', subView: '2B',
    titleTh: 'ภูเขาไฟปินาตูโบ (SO₂ 20 Mt)',
    descTh: 'ม่านละอองซัลเฟตสตราโตสเฟียร์ลดอุณหภูมิโลกราว −0.5 °C นาน 1–3 ปี',
    patch: { activeMode: 'mode2', mode2SubView: '2B', mode2BFocus: 'volcano', so2Mt: 20, volcanoYear: 1.1 }
  },
  {
    id: 'pangaea', mode: 'mode2', subView: '2B',
    titleTh: 'มหาทวีปพันเจีย (~250 ล้านปีก่อน)',
    descTh: 'แผ่นดินรวมเป็นผืนเดียว ใจกลางทวีปแห้งแล้งจัดและฤดูกาลสุดขั้ว',
    patch: { activeMode: 'mode2', mode2SubView: '2B', mode2BFocus: 'tectonic', tectonicMode: 'pangaea' }
  },
  {
    id: 'arctic-amplification', mode: 'mode3', subView: '3A',
    titleTh: 'การขยายความร้อนอาร์กติก',
    descTh: 'เปิดป้อนกลับน้ำแข็ง–อัลบีโด ไอน้ำ และเพอร์มาฟรอสต์ครบทั้ง 3 วงจร',
    patch: { activeMode: 'mode3', mode3SubView: '3A', baseForcingWm2: 4.5, enablePlanck: true, enableIceAlbedo: true, enableWaterVapor: true, enablePermafrost: true, iceAlbedoGain: 0.55, waterVaporGain: 1.25, permafrostGain: 0.28 }
  },
  {
    id: 'low-vs-cirrus', mode: 'mode3', subView: '3B',
    titleTh: 'เมฆต่ำเด่น vs เซอร์รัสบาง',
    descTh: 'เทียบผลสุทธิของเมฆคิวมูลัสต่ำ (เย็นลง) กับเมฆเซอร์รัสสูง (อุ่นขึ้น)',
    patch: { activeMode: 'mode3', mode3SubView: '3B', lowCloudPct: 75, highCirrusPct: 25 }
  },
  {
    id: 'ssp585-coral', mode: 'mode4', subView: '4A',
    titleTh: 'SSP5-8.5 ปี 2100 (ปะการังฟอกขาว)',
    descTh: 'pH น้ำทะเลลดเหลือ ~7.68 และความเสี่ยงปะการังฟอกขาวพุ่งสูงมาก',
    patch: { activeMode: 'mode4', mode4SubView: '4A', scenarioId: 'ssp585', year: 2100 }
  },
  {
    id: 'archimedes-gulf', mode: 'mode4', subView: '4B',
    titleTh: 'น้ำแข็งบก + ชายฝั่งอ่าวไทย',
    descTh: 'น้ำแข็งทะเลละลาย = 0.0 mm แต่พืดน้ำแข็งบนบกและน้ำอุ่นดันน้ำท่วมฝั่ง',
    patch: { activeMode: 'mode4', mode4SubView: '4B', scenarioId: 'ssp370', year: 2100, seaIceMeltPct: 95, landIceMeltPct: 40 }
  }
];

export function getActiveParamSubview(state) {
  if (state.activeMode === 'mode1') return state.mode1SubView || '1A';
  if (state.activeMode === 'mode2') return state.mode2SubView || '2A';
  if (state.activeMode === 'mode3') return state.mode3SubView || '3A';
  if (state.activeMode === 'mode4') return state.mode4SubView || '4A';
  return 'charts';
}

export function computeDynamicMechanismSummary(state) {
  if (state.activeMode === 'mode1') {
    const b = computeEnergyBudget(state);
    if (!b.ghgEnabled) {
      return {
        titleTh: 'โลกไร้แก๊สเรือนกระจก (ε = 0)',
        bodyTh: `พื้นผิวรับรังสีคลื่นสั้น ${b.absorbedSurface} หน่วย แต่ไม่มีการแผ่ย้อนกลับ (0 หน่วย) อุณหภูมิสมดุลลดเหลือ ${b.tsC}°C (${b.tsK} K)`
      };
    }
    if (state.mode1SubView === '1B') {
      return {
        titleTh: 'โมเลกุลแก๊สเรือนกระจก & ละอองลอย',
        bodyTh: `CO₂ ${state.co2Ppm} ppm • CH₄ ${state.ch4Ppb} ppb (ΔF รวม = ${b.dF_total >= 0 ? '+' : ''}${b.dF_total} W/m²) • ละอองลอย (${b.dF_aerosol} W/m²)`
      };
    }
    return {
      titleTh: 'งบประมาณพลังงานโลก 100 หน่วย',
      bodyTh: `สะท้อนรวม ${b.reflectedTotal} (${b.reflectedAir}+${b.reflectedCloud}+${b.reflectedSurface}) • ดูดกลืน ${b.absorbedTotal} (${b.absorbedAtmo}+${b.absorbedSurface}) • Tₛ ≈ ${b.tsC}°C`
    };
  }

  if (state.activeMode === 'mode2') {
    if (state.mode2SubView === '2C') {
      const sol = computeSolarCycleState({ sunspotNumber: state.sunspotNumber ?? 95, maunderMode: state.maunderMode });
      const px = computePaleoProxyState({ proxyType: state.paleoProxy || 'ice-core', sampleKyr: state.paleoKyr ?? 20 });
      return {
        titleTh: sol.maunderMode ? 'ยุคต่ำสุดมอนเดอร์ & บรรพภูมิอากาศ' : `จุดมืดดวงอาทิตย์ (${sol.sunspotNumber}) & บรรพภูมิอากาศ`,
        bodyTh: `${sol.summaryTh} • ${px.noteTh}`
      };
    }
    if (state.mode2SubView === '2B') {
      if (state.mode2BFocus === 'tectonic') {
        const tec = computeTectonicClimate(state.tectonicMode);
        return { titleTh: tec.titleTh, bodyTh: tec.summaryTh };
      }
      const vol = computeVolcanoImpact({ so2Mt: state.so2Mt, yearsSinceEruption: state.volcanoYear });
      return {
        titleTh: `ภูเขาไฟระเบิด (SO₂ ${vol.so2Mt} Mt • ปีที่ ${vol.yearsSinceEruption.toFixed(1)})`,
        bodyTh: `ΔT ≈ ${vol.deltaTC}°C • บังแสงอาทิตย์ ${vol.solarDimPct}% • ${vol.phaseTh}`
      };
    }
    const mil = computeMilankovitchState(state);
    return {
      titleTh: `มิลานโควิตช์ • ชี้${mil.poleStarTh}`,
      bodyTh: `e = ${mil.eccentricity} • แกนเอียง ${mil.obliquityDeg}° • รังสีฤดูร้อน 65°N = ${mil.insolation65N} W/m²`
    };
  }

  if (state.activeMode === 'mode3') {
    if (state.mode3SubView === '3B') {
      const c = computeCloudRadiativeEffect({ lowCloudPct: state.lowCloudPct, highCirrusPct: state.highCirrusPct });
      return {
        titleTh: 'เมฆชั้นต่ำ vs เมฆชั้นสูง (เซอร์รัส)',
        bodyTh: `เมฆต่ำ ${c.lowCloud.netWm2} W/m² (เย็นลง) • เซอร์รัส +${c.highCirrus.netWm2} W/m² (อุ่นขึ้น) • สุทธิ ${c.combinedNetWm2 >= 0 ? '+' : ''}${c.combinedNetWm2} W/m²`
      };
    }
    const fb = computeFeedbackSystem(state);
    return {
      titleTh: 'วงจรป้อนกลับภูมิอากาศ (ΔTₑq)',
      bodyTh: `เฉพาะ Planck +${fb.noFeedbackDeltaTC}°C • รวมป้อนกลับ +${fb.equilibriumDeltaTC}°C (ขยาย ${fb.gainFactor}×) • เพอร์มาฟรอสต์ละลาย ${fb.permafrostThawPct}%`
    };
  }

  const sc = computeScenarioAtYear(state);
  if (state.mode4SubView === '4B') {
    const slr = computeSeaLevelRise({ seaIceMeltPct: state.seaIceMeltPct, landIceMeltPct: state.landIceMeltPct, deltaTC: sc.deltaTC });
    return {
      titleTh: `ระดับน้ำทะเล (+${slr.totalSlrMm} mm • ${slr.totalSlrCm} cm)`,
      bodyTh: `น้ำแข็งทะเล = 0.0 mm • พืดน้ำแข็งบก +${slr.landIceContributionMm} mm • ขยายตัวน้ำทะเล +${slr.thermalExpansionMm} mm • อ่าวไทย: ${slr.gulfOfThailandImpact.riskLevelTh}`
    };
  }
  return {
    titleTh: `${sc.labelTh} • ปี ค.ศ. ${sc.year}`,
    bodyTh: `CO₂ ${sc.co2Ppm} ppm • ΔT +${sc.deltaTC}°C • pH ${sc.oceanPh} • ปะการังสมบูรณ์ ${sc.coralHealthPct}%`
  };
}
