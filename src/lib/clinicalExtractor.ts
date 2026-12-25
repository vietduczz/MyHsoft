import type {
  BiomarkerItem,
  Gender,
  ImagingEntry,
  LabPanel,
  TnmType,
  TumorMarkerEntry,
} from '@/types/patient'
import { createId } from './storage'
import { getTodayIso } from './handoverSummary'

export interface ExtractedClinicalData {
  patientCode?: string
  fullName?: string
  birthYear?: number
  gender?: Gender
  primarySite?: string
  pathology?: string
  histologicGrade?: string
  tnmType?: TnmType
  tnm?: string
  stage?: string
  ecog?: 0 | 1 | 2 | 3 | 4
  biomarkers: BiomarkerItem[]
  labPanel?: Partial<LabPanel>
  tumorMarkers: TumorMarkerEntry[]
  imaging?: Omit<ImagingEntry, 'id'>
  rawText: string
  source: 'local-regex' | 'gemini-ai'
}

function parseNumber(raw: string): number | undefined {
  const cleaned = raw.replace(/\s+/g, '').replace(',', '.')
  const num = Number(cleaned)
  return Number.isFinite(num) ? num : undefined
}

function extractDateIso(text: string): string {
  // Match YYYY-MM-DD
  const iso = text.match(/\b(20\d{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])\b/)
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  }
  // Match DD/MM/YYYY or DD-MM-YYYY (Vietnamese standard)
  const vn = text.match(/\b(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](20\d{2})\b/)
  if (vn) {
    return `${vn[3]}-${vn[2].padStart(2, '0')}-${vn[1].padStart(2, '0')}`
  }
  return getTodayIso()
}

function matchNumericField(text: string, patterns: RegExp[]): number | undefined {
  for (const regex of patterns) {
    const match = text.match(regex)
    if (match?.[1]) {
      const value = parseNumber(match[1])
      if (value !== undefined) return value
    }
  }
  return undefined
}

function inferBiomarkerHighlight(value: string): BiomarkerItem['highlight'] {
  const lower = value.toLowerCase()
  if (/(\+|dương|positive|mut|del|amplif|3\+|msi-h|dmmr)/i.test(lower)) return 'positive'
  if (/(-|âm|negative|wild|wt|0|1\+|mss|pmmr)/i.test(lower)) return 'negative'
  return 'neutral'
}

/**
 * Pure local regex extractor tailored for Vietnamese & English oncology labs,
 * tumor markers, TNM staging, molecular biomarkers, pathology, and imaging snippets.
 */
export function extractClinicalDataFromText(
  rawText: string,
  source: 'local-regex' | 'gemini-ai' = 'local-regex',
): ExtractedClinicalData {
  const text = rawText.replace(/\r/g, '\n')
  const detectedDate = extractDateIso(text)

  // 1. Demographics (optional)
  const codeMatch = text.match(/(?:Mã\s*(?:BN|HS|bệnh nhân|hồ sơ)|PID|ID)\s*[:#-]?\s*([A-Z0-9._-]{3,24})/i)
  const nameMatch = text.match(/(?:Họ\s*(?:và\s*)?tên|Bệnh nhân|BN)\s*[:\-]\s*([^\n,|;]{2,45})/i)
  const birthYearMatch = text.match(/(?:Năm sinh|NS|DOB)\s*[:\-]?\s*(19\d{2}|20[0-2]\d)\b/i)
  const genderMatch = text.match(/(?:Giới\s*tính|Giới)\s*[:\-]?\s*(Nam|Nữ)/i)

  // 2. TNM & Stage & ECOG
  const tnmMatch = text.match(/\b(yp|c|p)?(T(?:is|[0-4x])[a-d]?\s*N[0-3x][a-c]?\s*M[01x][a-c]?)\b/)
  const tnmPrefix = tnmMatch?.[1]
  const tnmType: TnmType | undefined =
    tnmPrefix === 'yp' ? 'ypTNM' : tnmPrefix === 'p' ? 'pTNM' : tnmPrefix === 'c' ? 'cTNM' : undefined
  const tnm = tnmMatch ? `${tnmPrefix ?? ''}${tnmMatch[2].replace(/\s+/g, '')}` : undefined

  const stageMatch = text.match(/(?:Giai\s*đoạn|GĐ|Stage)\s*[:\-]?\s*(IV[AB]?|III[ABC]?|II[AB]?|I[AB]?|0)\b/i)
  const stage = stageMatch?.[1]?.toUpperCase()

  const ecogMatch = text.match(/(?:ECOG(?:\s*PS)?|PS)\s*[:=\-]?\s*([0-4])\b/i)
  const ecog = ecogMatch ? (Number(ecogMatch[1]) as 0 | 1 | 2 | 3 | 4) : undefined

  // 3. Diagnosis & Pathology
  const dxMatch = text.match(/(?:Chẩn\s*đoán(?:\s*chính)?|Diagnosis)\s*[:\-]\s*([^\n]{4,140})/i)
  const pathMatch = text.match(/(?:Giải\s*phẫu\s*bệnh|GPB|Mô\s*bệnh\s*học|Pathology)\s*[:\-]\s*([^\n]{4,140})/i)
  const gradeMatch = text.match(/(?:Độ\s*mô\s*học|Grade|Biệt\s*hóa)\s*[:\-]?\s*([^\n,;]{2,40})/i)

  // 4. Core Oncology Labs
  const wbc = matchNumericField(text, [
    /\b(?:WBC|Bạch\s*cầu(?:\s*chung)?)\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)/i,
  ])
  const ancDirect = matchNumericField(text, [
    /\b(?:ANC|NEUT#|NEU#|Bạch\s*cầu\s*(?:đa\s*nhân\s*)?trung\s*tính)\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)(?!\s*%)/i,
  ])
  const neutrophilPct = matchNumericField(text, [
    /\b(?:NEUT%|NEU%|%?\s*Neutrophil|BC\s*trung\s*tính)\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)\s*%/i,
  ])
  const hb = matchNumericField(text, [
    /\b(?:HGB|Hb|Hemoglobin|Huyết\s*sắc\s*tố)\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)/i,
  ])
  const plt = matchNumericField(text, [
    /\b(?:PLT|Tiểu\s*cầu)\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)/i,
  ])
  const creatinine = matchNumericField(text, [
    /\b(?:Creatinine|Creatinin|CREA|Cre)\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)/i,
  ])
  const egfr = matchNumericField(text, [
    /\b(?:eGFR|MLCT|GFR)\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)/i,
  ])
  const ast = matchNumericField(text, [
    /\b(?:AST|SGOT|GOT)\s*(?:\([^)]*\))?\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)/i,
  ])
  const alt = matchNumericField(text, [
    /\b(?:ALT|SGPT|GPT)\s*(?:\([^)]*\))?\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)/i,
  ])
  const bilirubinTotal = matchNumericField(text, [
    /\b(?:Bilirubin\s*(?:toàn\s*phần|TP|Total)|TBil|Bili\s*TP)\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)/i,
  ])

  const computedAnc =
    ancDirect ??
    (wbc !== undefined && neutrophilPct !== undefined
      ? Math.round(((wbc * neutrophilPct) / 100) * 100) / 100
      : undefined)

  const hasAnyLab =
    wbc !== undefined ||
    computedAnc !== undefined ||
    hb !== undefined ||
    plt !== undefined ||
    creatinine !== undefined ||
    egfr !== undefined ||
    ast !== undefined ||
    alt !== undefined ||
    bilirubinTotal !== undefined

  const labPanel: Partial<LabPanel> | undefined = hasAnyLab
    ? {
        date: detectedDate,
        wbc,
        anc: computedAnc,
        neutrophilPct,
        hb,
        plt,
        creatinine,
        egfr,
        ast,
        alt,
        bilirubinTotal,
      }
    : undefined

  // 5. Tumor Markers
  const markerSpecs: Array<{ name: string; regex: RegExp; defaultUnit: string }> = [
    { name: 'CEA', regex: /\bCEA\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)\s*(ng\/mL|µg\/L|ug\/L)?/i, defaultUnit: 'ng/mL' },
    { name: 'CA 19-9', regex: /\bCA\s*-?\s*19[-.]?9\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)\s*(U\/mL|kU\/L)?/i, defaultUnit: 'U/mL' },
    { name: 'AFP', regex: /\bAFP\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)\s*(ng\/mL|IU\/mL)?/i, defaultUnit: 'ng/mL' },
    { name: 'PSA', regex: /\b(?:Total\s*)?PSA\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)\s*(ng\/mL)?/i, defaultUnit: 'ng/mL' },
    { name: 'SCC', regex: /\bSCC(?:-Ag)?\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)\s*(ng\/mL)?/i, defaultUnit: 'ng/mL' },
    { name: 'CA-125', regex: /\bCA\s*-?\s*125\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)\s*(U\/mL|kU\/L)?/i, defaultUnit: 'U/mL' },
    { name: 'CA 15-3', regex: /\bCA\s*-?\s*15[-.]?3\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)\s*(U\/mL|kU\/L)?/i, defaultUnit: 'U/mL' },
    { name: 'Cyfra 21-1', regex: /\bCyfra\s*21[-.]?1\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)\s*(ng\/mL)?/i, defaultUnit: 'ng/mL' },
    { name: 'NSE', regex: /\bNSE\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)\s*(ng\/mL)?/i, defaultUnit: 'ng/mL' },
    { name: 'LDH', regex: /\bLDH\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)\s*(U\/L)?/i, defaultUnit: 'U/L' },
  ]

  const tumorMarkers: TumorMarkerEntry[] = []
  for (const spec of markerSpecs) {
    const match = text.match(spec.regex)
    if (match?.[1]) {
      const value = parseNumber(match[1])
      if (value !== undefined) {
        tumorMarkers.push({
          id: createId('tm'),
          name: spec.name,
          value,
          unit: match[2] || spec.defaultUnit,
          date: detectedDate,
        })
      }
    }
  }

  // 6. Molecular Biomarkers / IHC
  const biomarkerSpecs: Array<{ name: string; regex: RegExp }> = [
    { name: 'ER', regex: /\bER\s*[:=\-]\s*([^\n,;]{1,30})/i },
    { name: 'PR', regex: /\bPR\s*[:=\-]\s*([^\n,;]{1,30})/i },
    { name: 'HER2', regex: /\bHER-?2(?:\/neu)?\s*[:=\-]\s*([^\n,;]{1,30})/i },
    { name: 'Ki-67', regex: /\bKi-?67\s*[:=\-]?\s*(\d{1,3}\s*%[^\n,;]{0,15})/i },
    { name: 'PD-L1', regex: /\bPD-?L1(?:\s*\([^)]+\))?\s*[:=\-]?\s*([^\n,;]{1,30})/i },
    { name: 'EGFR', regex: /\bEGFR\s*[:=\-]\s*([^\n,;]{1,40})/i },
    { name: 'ALK', regex: /\bALK\s*[:=\-]\s*([^\n,;]{1,30})/i },
    { name: 'KRAS', regex: /\bKRAS\s*[:=\-]\s*([^\n,;]{1,35})/i },
    { name: 'MSI/MMR', regex: /\b(?:MSI(?:\/MMR)?|MMR)\s*[:=\-]?\s*(MSI-H|MSI-L|MSS|dMMR|pMMR|[^\n,;]{1,25})/i },
    { name: 'EBV', regex: /\bEBV(?:\s*DNA)?\s*[:=\-]\s*([^\n,;]{1,30})/i },
    { name: 'HPV/p16', regex: /\b(?:HPV|p16)\s*[:=\-]\s*([^\n,;]{1,30})/i },
    { name: 'BRCA', regex: /\bBRCA\s*[12/]?\s*[:=\-]\s*([^\n,;]{1,35})/i },
  ]

  const biomarkers: BiomarkerItem[] = []
  for (const spec of biomarkerSpecs) {
    const match = text.match(spec.regex)
    const val = match?.[1]?.trim()
    if (val) {
      biomarkers.push({
        id: createId('bm'),
        name: spec.name,
        value: val,
        highlight: inferBiomarkerHighlight(val),
      })
    }
  }

  // 7. Imaging summary detection
  let imaging: Omit<ImagingEntry, 'id'> | undefined
  const imagingModalityMatch = text.match(/\b(PET-?CT|MRI|Cộng\s*hưởng\s*từ|CT\s*Scanner|CLVT|CT\s*ngực|CT\s*bụng|CT|Siêu\s*âm|Xạ\s*hình\s*xương)\b/i)
  const conclusionMatch = text.match(/(?:Kết\s*luận(?:\s*CĐHA)?|Conclusion|Impression)\s*[:\-]\s*([\s\S]{8,360})/i)
  if (imagingModalityMatch && conclusionMatch) {
    const rawMod = imagingModalityMatch[1].toUpperCase()
    const modality: ImagingEntry['modality'] = rawMod.includes('PET')
      ? 'PET-CT'
      : rawMod.includes('MRI') || rawMod.includes('CỘNG HƯỞNG')
        ? 'MRI'
        : rawMod.includes('SIÊU')
          ? 'Siêu âm'
          : rawMod.includes('XẠ HÌNH')
            ? 'Xạ hình xương'
            : 'CT'
    imaging = {
      date: detectedDate,
      modality,
      summary: conclusionMatch[1].trim().replace(/\s+/g, ' ').slice(0, 320),
    }
  }

  return {
    patientCode: codeMatch?.[1]?.trim(),
    fullName: nameMatch?.[1]?.trim(),
    birthYear: birthYearMatch ? Number(birthYearMatch[1]) : undefined,
    gender: genderMatch ? (genderMatch[1].toLowerCase() === 'nữ' ? 'Nữ' : 'Nam') : undefined,
    primarySite: dxMatch?.[1]?.trim(),
    pathology: pathMatch?.[1]?.trim(),
    histologicGrade: gradeMatch?.[1]?.trim(),
    tnmType,
    tnm,
    stage,
    ecog,
    biomarkers,
    labPanel,
    tumorMarkers,
    imaging,
    rawText,
    source,
  }
}
