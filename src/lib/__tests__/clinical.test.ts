import { describe, expect, it } from 'vitest'
import {
  assessAnc,
  calculateBMI,
  calculateBSA,
  calculateCarboplatinDose,
  calculateCrCl,
  calculateOpioidOme,
  evaluateLabAlerts,
} from '@/lib/clinicalCalculators'
import { extractClinicalDataFromText } from '@/lib/clinicalExtractor'
import { generateHandoverSummary } from '@/lib/handoverSummary'
import {
  exportPatientsToCsv,
  exportPatientsToJson,
  parseImportedJson,
} from '@/lib/storage'
import { createDemoPatients } from '@/data/demoPatients'

describe('Oncology Clinical Calculators', () => {
  it('computes BSA (Mosteller) and BMI accurately', () => {
    expect(calculateBSA(60, 165)).toBe(1.66)
    expect(calculateBMI(60, 165)).toBe(22)
    expect(calculateBSA(0, 165)).toBeNull()
  })

  it('computes Cockcroft-Gault CrCl for both µmol/L and mg/dL and sex factor', () => {
    const maleUmol = calculateCrCl({
      age: 60,
      weightKg: 60,
      creatinine: 88.4,
      unit: 'umol',
      gender: 'Nam',
    })
    expect(maleUmol).toBe(66.7)

    const femaleMg = calculateCrCl({
      age: 60,
      weightKg: 60,
      creatinine: 1.0,
      unit: 'mgdl',
      gender: 'Nữ',
    })
    expect(femaleMg).toBe(56.7)
  })

  it('computes Carboplatin Calvert dose with optional 125 mL/min GFR cap', () => {
    const uncapped = calculateCarboplatinDose({ targetAuc: 5, gfr: 80 })
    expect(uncapped).toEqual({ doseMg: 525, effectiveGfr: 80, capped: false })

    const capped = calculateCarboplatinDose({ targetAuc: 5, gfr: 150, capGfr: true })
    expect(capped).toEqual({ doseMg: 750, effectiveGfr: 125, capped: true })
  })

  it('classifies ANC per CTCAE v5.0 thresholds', () => {
    expect(assessAnc({ wbc: 4.0, neutrophilPct: 50 })?.ctcaeGrade).toBe(0)
    expect(assessAnc({ wbc: 2.5, neutrophilPct: 48 })?.ctcaeGrade).toBe(2)
    expect(assessAnc({ ancDirect: 0.75 })?.ctcaeGrade).toBe(3)
    expect(assessAnc({ ancDirect: 0.35 })?.ctcaeGrade).toBe(4)
  })

  it('converts opioids to Oral Morphine Equivalent (OME) and breakthrough rescue range', () => {
    const fentanyl = calculateOpioidOme('fentanyl_td', 25)
    expect(fentanyl).toEqual({
      omeMgPerDay: 60,
      ivMorphineMgPerDay: 20,
      rescuePoMin: 6,
      rescuePoMax: 9,
    })
  })

  it('flags critical oncology lab abnormalities', () => {
    const alerts = evaluateLabAlerts({
      id: 'l1',
      date: '2026-12-25',
      wbc: 2.0,
      anc: 0.8,
      hb: 78,
      plt: 85,
      creatinine: 165,
    })
    const fields = alerts.map((a) => `${a.field}:${a.severity}`)
    expect(fields).toContain('anc:danger')
    expect(fields).toContain('hb:danger')
    expect(fields).toContain('plt:warning')
    expect(fields).toContain('creatinine:danger')
  })
})

describe('Clinical Document Regex Extractor', () => {
  it('extracts Vietnamese labs, tumor markers, TNM, biomarkers, and imaging', () => {
    const sample = `
      Mã BN: UT-2026-9988 | Họ tên: N.T.B | Năm sinh: 1968 | Giới tính: Nữ
      Chẩn đoán: Ung thư phổi không tế bào nhỏ thùy dưới trái
      Giải phẫu bệnh: Ung thư biểu mô tuyến biệt hóa vừa
      Phân giai đoạn: cT3N2M1a Giai đoạn IVA | ECOG: 1
      EGFR: Exon 19 del (+); PD-L1: TPS 40%; ALK: Âm tính
      Ngày 24/12/2026
      WBC: 3,4 G/L | NEUT%: 50% | Hb: 105 g/L | PLT: 168 G/L
      Creatinine: 79 | eGFR: 84 | AST: 32 | ALT: 28 | Bilirubin TP: 11,5
      CEA: 24,8 ng/mL | Cyfra 21-1: 5,2 ng/mL
      CT ngực: Kết luận: U thùy dưới phổi trái 38x29mm, hạch trung thất 18mm.
    `
    const extracted = extractClinicalDataFromText(sample)
    expect(extracted.patientCode).toBe('UT-2026-9988')
    expect(extracted.birthYear).toBe(1968)
    expect(extracted.gender).toBe('Nữ')
    expect(extracted.tnm).toBe('cT3N2M1a')
    expect(extracted.tnmType).toBe('cTNM')
    expect(extracted.stage).toBe('IVA')
    expect(extracted.ecog).toBe(1)
    expect(extracted.labPanel?.date).toBe('2026-12-24')
    expect(extracted.labPanel?.wbc).toBe(3.4)
    expect(extracted.labPanel?.anc).toBe(1.7)
    expect(extracted.labPanel?.hb).toBe(105)
    expect(extracted.labPanel?.bilirubinTotal).toBe(11.5)
    expect(extracted.tumorMarkers.map((m) => `${m.name}:${m.value}`)).toEqual([
      'CEA:24.8',
      'Cyfra 21-1:5.2',
    ])
    expect(extracted.biomarkers.length).toBeGreaterThanOrEqual(3)
    expect(extracted.imaging?.modality).toBe('CT')
    expect(extracted.imaging?.summary).toContain('38x29mm')
  })
})

describe('Handover Summary & JSON/CSV Backup', () => {
  it('generates concise handover & detailed tumor-board summaries', () => {
    const [demo] = createDemoPatients()
    const brief = generateHandoverSummary(demo, 'brief')
    const tb = generateHandoverSummary(demo, 'tumor-board')

    expect(brief).toContain('N.V.H')
    expect(brief).toContain('cT3N2M1b')
    expect(brief).toContain('CEA')
    expect(tb).toContain('Quá trình điều trị:')
    expect(tb).toContain('Kế hoạch tiếp theo:')
  })

  it('round-trips JSON backup and exports UTF-8 BOM CSV for Excel', () => {
    const demos = createDemoPatients()
    const json = exportPatientsToJson(demos)
    const restored = parseImportedJson(json)
    expect(restored).toHaveLength(demos.length)
    expect(restored[0].patientCode).toBe(demos[0].patientCode)

    const csv = exportPatientsToCsv(demos)
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('Mã BN')
    expect(csv).toContain('UT-2026-0142')
  })

  it('includes medical (Nội khoa) treatment and free-text notes in summary & backup', () => {
    const [demo] = createDemoPatients()
    const enriched = {
      ...demo,
      treatments: [
        ...demo.treatments,
        {
          id: 'tr_med',
          modality: 'medical' as const,
          date: '2026-12-26',
          title: 'Kháng sinh & G-CSF',
          details: 'Filgrastim 300mcg TDD x 3 ngày',
        },
      ],
      treatmentFreeNote: 'Truyền NaCl 0.9% + giảm đau bậc 2',
      activeIssuesFreeNote: 'Đau âm ỉ ngực phải VAS 4/10',
      otherLabsNote: 'CRP 28 mg/L, INR 1.05, Na 136, K 3.9',
    }

    const summary = generateHandoverSummary(enriched, 'tumor-board')
    expect(summary).toContain('Nội khoa: Kháng sinh & G-CSF')
    expect(summary).toContain('Truyền NaCl 0.9%')
    expect(summary).toContain('Đau âm ỉ ngực phải')
    expect(summary).toContain('XN khác: CRP 28 mg/L')

    const restored = parseImportedJson(exportPatientsToJson([enriched]))
    expect(restored[0].otherLabsNote).toBe(enriched.otherLabsNote)
    expect(restored[0].treatmentFreeNote).toBe(enriched.treatmentFreeNote)
    expect(restored[0].activeIssuesFreeNote).toBe(enriched.activeIssuesFreeNote)

    const csv = exportPatientsToCsv([enriched])
    expect(csv).toContain('XN khác')
    expect(csv).toContain('CRP 28 mg/L')
  })
})
