import type { ExtractedClinicalData } from './clinicalExtractor'
import { createId } from './storage'
import { getTodayIso } from './handoverSummary'
import { fileToBase64 } from './documentReader'
import type { BiomarkerItem, Gender, ImagingEntry, TnmType, TumorMarkerEntry } from '@/types/patient'

const SYSTEM_PROMPT = `Bạn là trợ lý trích xuất dữ liệu y khoa chuyên ngành Ung thư tại Việt Nam.
Hãy trích xuất các thông tin có trong văn bản/ảnh/PDF sau thành JSON duy nhất (KHÔNG giải thích thêm, KHÔNG markdown thừa).
Chỉ điền trường nào thực sự có trong tài liệu; trường nào không có hãy bỏ qua hoặc để null.
Schema JSON bắt buộc:
{
  "patientCode": string | null,
  "fullName": string | null,
  "birthYear": number | null,
  "gender": "Nam" | "Nữ" | null,
  "primarySite": string | null,
  "pathology": string | null,
  "histologicGrade": string | null,
  "tnmType": "cTNM" | "pTNM" | "ypTNM" | null,
  "tnm": string | null,
  "stage": string | null,
  "ecog": 0 | 1 | 2 | 3 | 4 | null,
  "biomarkers": [{ "name": string, "value": string, "highlight": "positive" | "negative" | "neutral" }],
  "labPanel": {
    "date": "YYYY-MM-DD",
    "wbc": number | null,
    "anc": number | null,
    "neutrophilPct": number | null,
    "hb": number | null,
    "plt": number | null,
    "creatinine": number | null,
    "egfr": number | null,
    "ast": number | null,
    "alt": number | null,
    "bilirubinTotal": number | null
  } | null,
  "tumorMarkers": [{ "name": string, "value": number, "unit": string, "date": "YYYY-MM-DD" }],
  "imaging": {
    "date": "YYYY-MM-DD",
    "modality": "CT" | "MRI" | "PET-CT" | "Siêu âm" | "X-quang" | "Xạ hình xương" | "Khác",
    "region": string | null,
    "summary": string
  } | null
}`

interface GeminiRawPayload {
  patientCode?: string | null
  fullName?: string | null
  birthYear?: number | null
  gender?: Gender | null
  primarySite?: string | null
  pathology?: string | null
  histologicGrade?: string | null
  tnmType?: TnmType | null
  tnm?: string | null
  stage?: string | null
  ecog?: 0 | 1 | 2 | 3 | 4 | null
  biomarkers?: Array<{ name: string; value: string; highlight?: BiomarkerItem['highlight'] }>
  labPanel?: Record<string, number | string | null | undefined> | null
  tumorMarkers?: Array<{ name: string; value: number; unit?: string; date?: string }>
  imaging?: {
    date?: string
    modality?: ImagingEntry['modality']
    region?: string | null
    summary?: string
  } | null
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
  }
  return trimmed
}

export async function extractWithGemini(params: {
  apiKey: string
  file?: File
  text?: string
}): Promise<ExtractedClinicalData> {
  const { apiKey, file, text } = params
  if (!apiKey.trim()) {
    throw new Error('Chưa nhập Gemini API Key.')
  }

  const parts: Array<Record<string, unknown>> = [{ text: SYSTEM_PROMPT }]

  if (file) {
    const { base64, mimeType } = await fileToBase64(file)
    parts.push({
      inline_data: {
        mime_type: mimeType,
        data: base64,
      },
    })
  }
  if (text?.trim()) {
    parts.push({ text: `Nội dung tài liệu lâm sàng:\n${text.trim()}` })
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey.trim())}`
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    }),
  })

  if (!response.ok) {
    const errText = await response.text().catch(() => '')
    throw new Error(
      `Gemini API lỗi (${response.status}). Kiểm tra lại API Key hoặc hạn mức. ${errText.slice(0, 140)}`,
    )
  }

  const json = await response.json()
  const rawContent: string | undefined =
    json?.candidates?.[0]?.content?.parts?.[0]?.text

  if (!rawContent) {
    throw new Error('Gemini không trả về dữ liệu trích xuất.')
  }

  const parsed = JSON.parse(stripJsonFences(rawContent)) as GeminiRawPayload
  const today = getTodayIso()

  const biomarkers: BiomarkerItem[] = (parsed.biomarkers ?? [])
    .filter((b) => b?.name && b?.value)
    .map((b) => ({
      id: createId('bm'),
      name: String(b.name).trim(),
      value: String(b.value).trim(),
      highlight: b.highlight ?? 'neutral',
    }))

  const tumorMarkers: TumorMarkerEntry[] = (parsed.tumorMarkers ?? [])
    .filter((m) => m?.name && typeof m.value === 'number' && Number.isFinite(m.value))
    .map((m) => ({
      id: createId('tm'),
      name: String(m.name).trim(),
      value: m.value,
      unit: m.unit || 'ng/mL',
      date: m.date || today,
    }))

  let labPanel: ExtractedClinicalData['labPanel']
  if (parsed.labPanel) {
    const lp = parsed.labPanel
    const num = (k: string) => (typeof lp[k] === 'number' && Number.isFinite(lp[k]) ? (lp[k] as number) : undefined)
    const clean = {
      date: typeof lp.date === 'string' && lp.date ? lp.date : today,
      wbc: num('wbc'),
      anc: num('anc'),
      neutrophilPct: num('neutrophilPct'),
      hb: num('hb'),
      plt: num('plt'),
      creatinine: num('creatinine'),
      egfr: num('egfr'),
      ast: num('ast'),
      alt: num('alt'),
      bilirubinTotal: num('bilirubinTotal'),
    }
    if (
      clean.wbc !== undefined ||
      clean.anc !== undefined ||
      clean.hb !== undefined ||
      clean.plt !== undefined ||
      clean.creatinine !== undefined ||
      clean.ast !== undefined ||
      clean.alt !== undefined ||
      clean.bilirubinTotal !== undefined
    ) {
      labPanel = clean
    }
  }

  const imaging =
    parsed.imaging?.summary?.trim()
      ? {
          date: parsed.imaging.date || today,
          modality: parsed.imaging.modality || ('CT' as const),
          region: parsed.imaging.region || undefined,
          summary: parsed.imaging.summary.trim(),
        }
      : undefined

  return {
    patientCode: parsed.patientCode || undefined,
    fullName: parsed.fullName || undefined,
    birthYear: typeof parsed.birthYear === 'number' ? parsed.birthYear : undefined,
    gender: parsed.gender || undefined,
    primarySite: parsed.primarySite || undefined,
    pathology: parsed.pathology || undefined,
    histologicGrade: parsed.histologicGrade || undefined,
    tnmType: parsed.tnmType || undefined,
    tnm: parsed.tnm || undefined,
    stage: parsed.stage || undefined,
    ecog: typeof parsed.ecog === 'number' ? parsed.ecog : undefined,
    biomarkers,
    labPanel,
    tumorMarkers,
    imaging,
    rawText: text || (file ? `[AI đọc trực tiếp file: ${file.name}]` : ''),
    source: 'gemini-ai',
  }
}
