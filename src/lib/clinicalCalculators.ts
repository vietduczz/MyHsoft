import type { Gender, LabPanel } from '@/types/patient'

/** Mosteller BSA formula (m²) */
export function calculateBSA(weightKg: number, heightCm: number): number | null {
  if (!Number.isFinite(weightKg) || !Number.isFinite(heightCm) || weightKg <= 0 || heightCm <= 0) {
    return null
  }
  return Math.round(Math.sqrt((weightKg * heightCm) / 3600) * 100) / 100
}

/** BMI (kg/m²) */
export function calculateBMI(weightKg: number, heightCm: number): number | null {
  if (!Number.isFinite(weightKg) || !Number.isFinite(heightCm) || weightKg <= 0 || heightCm <= 0) {
    return null
  }
  const heightM = heightCm / 100
  return Math.round((weightKg / (heightM * heightM)) * 10) / 10
}

/**
 * Cockcroft-Gault Creatinine Clearance (mL/min)
 * unit: 'umol' (Vietnamese standard, µmol/L) or 'mgdl' (mg/dL)
 */
export function calculateCrCl(params: {
  age: number
  weightKg: number
  creatinine: number
  unit: 'umol' | 'mgdl'
  gender: Gender
}): number | null {
  const { age, weightKg, creatinine, unit, gender } = params
  if (
    !Number.isFinite(age) ||
    !Number.isFinite(weightKg) ||
    !Number.isFinite(creatinine) ||
    age <= 0 ||
    age >= 135 ||
    weightKg <= 0 ||
    creatinine <= 0
  ) {
    return null
  }
  const scrMgDl = unit === 'umol' ? creatinine / 88.4 : creatinine
  if (scrMgDl <= 0) return null
  const sexFactor = gender === 'Nữ' ? 0.85 : 1
  const crcl = (((140 - age) * weightKg) / (72 * scrMgDl)) * sexFactor
  return Math.round(crcl * 10) / 10
}

/**
 * Calvert Formula for Carboplatin dosing (mg)
 * Applies standard FDA/NCCN GFR cap at 125 mL/min when capGfr is enabled (default true)
 */
export function calculateCarboplatinDose(params: {
  targetAuc: number
  gfr: number
  capGfr?: boolean
}): { doseMg: number; effectiveGfr: number; capped: boolean } | null {
  const { targetAuc, gfr, capGfr = true } = params
  if (!Number.isFinite(targetAuc) || !Number.isFinite(gfr) || targetAuc <= 0 || gfr <= 0) {
    return null
  }
  const capped = capGfr && gfr > 125
  const effectiveGfr = capped ? 125 : gfr
  const doseMg = Math.round(targetAuc * (effectiveGfr + 25))
  return { doseMg, effectiveGfr: Math.round(effectiveGfr * 10) / 10, capped }
}

export interface AncAssessment {
  anc: number
  ctcaeGrade: 0 | 1 | 2 | 3 | 4
  label: string
  guidance: string
  severity: 'normal' | 'warning' | 'danger'
}

/**
 * Calculate ANC from WBC (G/L) & Neutrophil % (or direct ANC) and classify per CTCAE v5.0
 */
export function assessAnc(params: {
  ancDirect?: number
  wbc?: number
  neutrophilPct?: number
}): AncAssessment | null {
  let anc: number | undefined = params.ancDirect
  if (
    (anc === undefined || !Number.isFinite(anc)) &&
    params.wbc !== undefined &&
    params.neutrophilPct !== undefined &&
    Number.isFinite(params.wbc) &&
    Number.isFinite(params.neutrophilPct) &&
    params.wbc >= 0 &&
    params.neutrophilPct >= 0
  ) {
    anc = Math.round(((params.wbc * params.neutrophilPct) / 100) * 100) / 100
  }

  if (anc === undefined || !Number.isFinite(anc) || anc < 0) return null

  const rounded = Math.round(anc * 100) / 100

  if (rounded >= 1.5) {
    return {
      anc: rounded,
      ctcaeGrade: 0,
      label: 'Bình thường (≥ 1.5 G/L)',
      guidance: 'Đủ ngưỡng ANC tiêu chuẩn để truyền hóa chất chu kỳ kế tiếp.',
      severity: 'normal',
    }
  }
  if (rounded >= 1.0) {
    return {
      anc: rounded,
      ctcaeGrade: 2,
      label: 'CTCAE Độ 2 (1.0 – <1.5 G/L)',
      guidance: 'Hạ bạch cầu mức vừa — cân nhắc trì hoãn hóa chất hoặc theo dõi sát tùy phác đồ.',
      severity: 'warning',
    }
  }
  if (rounded >= 0.5) {
    return {
      anc: rounded,
      ctcaeGrade: 3,
      label: 'CTCAE Độ 3 (0.5 – <1.0 G/L)',
      guidance: 'Hạ bạch cầu nặng — tạm hoãn hóa chất, đánh giá chỉ định G-CSF.',
      severity: 'danger',
    }
  }
  return {
    anc: rounded,
    ctcaeGrade: 4,
    label: 'CTCAE Độ 4 (< 0.5 G/L)',
    guidance: 'Nguy cơ cao sốt giảm bạch cầu — xem xét G-CSF, hướng dẫn dấu hiệu sốt ≥ 38.3°C.',
    severity: 'danger',
  }
}

export type OpioidDrugKey =
  | 'morphine_po'
  | 'morphine_iv'
  | 'oxycodone_po'
  | 'tramadol_po'
  | 'codeine_po'
  | 'fentanyl_td'

export interface OpioidMeta {
  key: OpioidDrugKey
  label: string
  unit: string
  omeFactor: number // Oral Morphine Equivalent (mg/day per 1 unit/day)
}

export const OPIOID_LIST: OpioidMeta[] = [
  { key: 'morphine_po', label: 'Morphine uống (PO)', unit: 'mg/ngày', omeFactor: 1 },
  { key: 'morphine_iv', label: 'Morphine tiêm TM/TDD (IV/SC)', unit: 'mg/ngày', omeFactor: 3 },
  { key: 'oxycodone_po', label: 'Oxycodone uống (PO)', unit: 'mg/ngày', omeFactor: 1.5 },
  { key: 'tramadol_po', label: 'Tramadol uống (PO)', unit: 'mg/ngày', omeFactor: 0.1 },
  { key: 'codeine_po', label: 'Codeine uống (PO)', unit: 'mg/ngày', omeFactor: 0.15 },
  { key: 'fentanyl_td', label: 'Fentanyl dán da (patch)', unit: 'mcg/giờ', omeFactor: 2.4 },
]

/**
 * Compute Oral Morphine Equivalent (OME mg/day) and recommended breakthrough rescue dose (10–15% daily OME)
 */
export function calculateOpioidOme(drug: OpioidDrugKey, dailyDose: number): {
  omeMgPerDay: number
  ivMorphineMgPerDay: number
  rescuePoMin: number
  rescuePoMax: number
} | null {
  if (!Number.isFinite(dailyDose) || dailyDose <= 0) return null
  const meta = OPIOID_LIST.find((item) => item.key === drug)
  if (!meta) return null
  const omeMgPerDay = Math.round(dailyDose * meta.omeFactor * 10) / 10
  const ivMorphineMgPerDay = Math.round((omeMgPerDay / 3) * 10) / 10
  return {
    omeMgPerDay,
    ivMorphineMgPerDay,
    rescuePoMin: Math.round(omeMgPerDay * 0.1 * 10) / 10,
    rescuePoMax: Math.round(omeMgPerDay * 0.15 * 10) / 10,
  }
}

export type LabSeverity = 'normal' | 'warning' | 'danger'

export interface LabFieldAlert {
  field: string
  label: string
  value: number
  unit: string
  severity: LabSeverity
  note: string
}

/**
 * Evaluate oncology-relevant lab thresholds for rapid 2-second scan before chemotherapy/radiotherapy
 */
export function evaluateLabAlerts(lab?: LabPanel): LabFieldAlert[] {
  if (!lab) return []
  const alerts: LabFieldAlert[] = []

  const ancVal =
    lab.anc ??
    (lab.wbc !== undefined && lab.neutrophilPct !== undefined
      ? Math.round(((lab.wbc * lab.neutrophilPct) / 100) * 100) / 100
      : undefined)

  if (ancVal !== undefined) {
    if (ancVal < 1.0) {
      alerts.push({
        field: 'anc',
        label: 'ANC',
        value: ancVal,
        unit: 'G/L',
        severity: 'danger',
        note: ancVal < 0.5 ? 'CTCAE G4 (<0.5)' : 'CTCAE G3 (<1.0)',
      })
    } else if (ancVal < 1.5) {
      alerts.push({
        field: 'anc',
        label: 'ANC',
        value: ancVal,
        unit: 'G/L',
        severity: 'warning',
        note: 'CTCAE G2 (<1.5)',
      })
    }
  }

  if (lab.wbc !== undefined && ancVal === undefined) {
    if (lab.wbc < 2.0) {
      alerts.push({
        field: 'wbc',
        label: 'WBC',
        value: lab.wbc,
        unit: 'G/L',
        severity: 'danger',
        note: 'Giảm BC nặng',
      })
    } else if (lab.wbc < 3.0) {
      alerts.push({
        field: 'wbc',
        label: 'WBC',
        value: lab.wbc,
        unit: 'G/L',
        severity: 'warning',
        note: 'Giảm BC nhẹ',
      })
    }
  }

  if (lab.hb !== undefined) {
    // Support both g/L (Vietnam standard, e.g. 95 g/L) and g/dL (e.g. 9.5 g/dL)
    const hbGL = lab.hb < 30 ? lab.hb * 10 : lab.hb
    if (hbGL < 80) {
      alerts.push({
        field: 'hb',
        label: 'Hb',
        value: lab.hb,
        unit: lab.hb < 30 ? 'g/dL' : 'g/L',
        severity: 'danger',
        note: 'Thiếu máu G3 (<80 g/L)',
      })
    } else if (hbGL < 100) {
      alerts.push({
        field: 'hb',
        label: 'Hb',
        value: lab.hb,
        unit: lab.hb < 30 ? 'g/dL' : 'g/L',
        severity: 'warning',
        note: 'Thiếu máu G2 (<100 g/L)',
      })
    }
  }

  if (lab.plt !== undefined) {
    if (lab.plt < 50) {
      alerts.push({
        field: 'plt',
        label: 'PLT',
        value: lab.plt,
        unit: 'G/L',
        severity: 'danger',
        note: 'Giảm TC nặng (<50)',
      })
    } else if (lab.plt < 100) {
      alerts.push({
        field: 'plt',
        label: 'PLT',
        value: lab.plt,
        unit: 'G/L',
        severity: 'warning',
        note: 'Giảm TC (<100)',
      })
    }
  }

  if (lab.creatinine !== undefined) {
    // µmol/L standard (>110 mild, >150 severe); if <10 assume mg/dL
    const crUmol = lab.creatinine < 15 ? lab.creatinine * 88.4 : lab.creatinine
    if (crUmol >= 150) {
      alerts.push({
        field: 'creatinine',
        label: 'Creatinine',
        value: lab.creatinine,
        unit: lab.creatinine < 15 ? 'mg/dL' : 'µmol/L',
        severity: 'danger',
        note: 'Tăng Creatinine rõ',
      })
    } else if (crUmol > 110) {
      alerts.push({
        field: 'creatinine',
        label: 'Creatinine',
        value: lab.creatinine,
        unit: lab.creatinine < 15 ? 'mg/dL' : 'µmol/L',
        severity: 'warning',
        note: 'Tăng Creatinine nhẹ',
      })
    }
  }

  if (lab.egfr !== undefined && lab.egfr < 60) {
    alerts.push({
      field: 'egfr',
      label: 'eGFR',
      value: lab.egfr,
      unit: 'mL/ph',
      severity: lab.egfr < 45 ? 'danger' : 'warning',
      note: lab.egfr < 45 ? 'Lưu ý chỉnh liều Cisplatin' : 'Giảm MLCT nhẹ',
    })
  }

  if (lab.ast !== undefined && lab.ast > 80) {
    alerts.push({
      field: 'ast',
      label: 'AST',
      value: lab.ast,
      unit: 'U/L',
      severity: lab.ast >= 200 ? 'danger' : 'warning',
      note: 'Tăng men gan',
    })
  }

  if (lab.alt !== undefined && lab.alt > 80) {
    alerts.push({
      field: 'alt',
      label: 'ALT',
      value: lab.alt,
      unit: 'U/L',
      severity: lab.alt >= 200 ? 'danger' : 'warning',
      note: 'Tăng men gan',
    })
  }

  if (lab.bilirubinTotal !== undefined && lab.bilirubinTotal > 21) {
    alerts.push({
      field: 'bilirubinTotal',
      label: 'Bilirubin TP',
      value: lab.bilirubinTotal,
      unit: 'µmol/L',
      severity: lab.bilirubinTotal >= 34 ? 'danger' : 'warning',
      note: 'Tăng Bilirubin',
    })
  }

  return alerts
}

export function getLabCellSeverity(
  field: keyof LabPanel,
  value?: number,
): LabSeverity {
  if (value === undefined || !Number.isFinite(value)) return 'normal'
  switch (field) {
    case 'anc':
      return value < 1.0 ? 'danger' : value < 1.5 ? 'warning' : 'normal'
    case 'wbc':
      return value < 2.0 ? 'danger' : value < 3.0 ? 'warning' : 'normal'
    case 'hb': {
      const hbGL = value < 30 ? value * 10 : value
      return hbGL < 80 ? 'danger' : hbGL < 100 ? 'warning' : 'normal'
    }
    case 'plt':
      return value < 50 ? 'danger' : value < 100 ? 'warning' : 'normal'
    case 'creatinine': {
      const crUmol = value < 15 ? value * 88.4 : value
      return crUmol >= 150 ? 'danger' : crUmol > 110 ? 'warning' : 'normal'
    }
    case 'egfr':
      return value < 45 ? 'danger' : value < 60 ? 'warning' : 'normal'
    case 'ast':
    case 'alt':
      return value >= 200 ? 'danger' : value > 80 ? 'warning' : 'normal'
    case 'bilirubinTotal':
      return value >= 34 ? 'danger' : value > 21 ? 'warning' : 'normal'
    default:
      return 'normal'
  }
}
