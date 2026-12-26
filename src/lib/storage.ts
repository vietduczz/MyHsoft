import { PATIENT_STATUS_MAP, type Patient } from '@/types/patient'
import { createDemoPatients } from '@/data/demoPatients'
import { formatTreatmentOneLine, getPatientAge } from './handoverSummary'

export const PATIENTS_STORAGE_KEY = 'myhsoft_patients_v1'
const PATIENTS_KEY = PATIENTS_STORAGE_KEY
const SEEDED_KEY = 'myhsoft_seeded_v1'
const GEMINI_KEY = 'myhsoft_gemini_api_key'
const THEME_KEY = 'myhsoft_theme'

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}

export function loadPatients(): Patient[] {
  try {
    const raw = localStorage.getItem(PATIENTS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return parsed.map(normalizePatient)
      }
    }
    if (!localStorage.getItem(SEEDED_KEY)) {
      const demo = createDemoPatients()
      savePatients(demo)
      localStorage.setItem(SEEDED_KEY, '1')
      return demo
    }
    return []
  } catch {
    return []
  }
}

export function savePatients(patients: Patient[]): { ok: boolean; error?: string } {
  try {
    localStorage.setItem(PATIENTS_KEY, JSON.stringify(patients))
    return { ok: true }
  } catch (err) {
    console.error('Failed to persist patients to localStorage:', err)
    return {
      ok: false,
      error:
        'Bộ nhớ trình duyệt đã đầy hoặc bị chặn lưu cục bộ. Hãy xuất Backup JSON ngay để tránh mất dữ liệu.',
    }
  }
}

export function normalizePatient(raw: Partial<Patient>): Patient {
  const now = new Date().toISOString()
  return {
    id: raw.id || createId('pt'),
    patientCode: raw.patientCode ?? '',
    fullName: raw.fullName ?? 'Chưa rõ tên',
    birthYear: raw.birthYear,
    gender: raw.gender,
    location: raw.location ?? '',
    status: raw.status && raw.status in PATIENT_STATUS_MAP ? raw.status : 'inpatient',
    priority: raw.priority ?? 'normal',
    weightKg: raw.weightKg,
    heightCm: raw.heightCm,
    admissionDate: raw.admissionDate,
    phone: raw.phone,
    diagnosis: {
      primarySite: raw.diagnosis?.primarySite ?? '',
      pathology: raw.diagnosis?.pathology ?? '',
      histologicGrade: raw.diagnosis?.histologicGrade ?? '',
      tnmType: raw.diagnosis?.tnmType,
      tnm: raw.diagnosis?.tnm ?? '',
      stage: raw.diagnosis?.stage ?? '',
      lineOfTherapy: raw.diagnosis?.lineOfTherapy ?? '',
      biomarkers: Array.isArray(raw.diagnosis?.biomarkers) ? raw.diagnosis.biomarkers : [],
      ecog: raw.diagnosis?.ecog,
      kps: raw.diagnosis?.kps,
      comorbidities: raw.diagnosis?.comorbidities ?? '',
      allergies: raw.diagnosis?.allergies ?? '',
    },
    treatments: Array.isArray(raw.treatments) ? raw.treatments : [],
    treatmentFreeNote: raw.treatmentFreeNote ?? '',
    tumorMarkers: Array.isArray(raw.tumorMarkers) ? raw.tumorMarkers : [],
    labs: Array.isArray(raw.labs) ? raw.labs : [],
    otherLabsNote: raw.otherLabsNote ?? '',
    imaging: Array.isArray(raw.imaging) ? raw.imaging : [],
    pinnedRoundNote: raw.pinnedRoundNote ?? '',
    pinnedRoundNoteUpdatedAt: raw.pinnedRoundNoteUpdatedAt,
    activeIssues: Array.isArray(raw.activeIssues) ? raw.activeIssues : [],
    activeIssuesFreeNote: raw.activeIssuesFreeNote ?? '',
    planItems: Array.isArray(raw.planItems) ? raw.planItems : [],
    createdAt: raw.createdAt || now,
    updatedAt: raw.updatedAt || now,
  }
}

export function exportPatientsToJson(patients: Patient[]): string {
  return JSON.stringify(
    {
      app: 'MyHsoft',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      count: patients.length,
      patients,
    },
    null,
    2,
  )
}

export function parseImportedJson(jsonText: string): Patient[] {
  const parsed = JSON.parse(jsonText)
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && Array.isArray(parsed.patients)
      ? parsed.patients
      : null

  if (!list) {
    throw new Error('File JSON không đúng định dạng MyHsoft (thiếu danh sách bệnh nhân).')
  }

  return list.map((item: Partial<Patient>) => normalizePatient(item))
}

function escapeCsvCell(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return ''
  const str = String(value)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Generates UTF-8 BOM CSV so Vietnamese characters open cleanly in Excel.
 */
export function exportPatientsToCsv(patients: Patient[]): string {
  const headers = [
    'Mã BN',
    'Họ tên / Viết tắt',
    'Năm sinh',
    'Tuổi',
    'Giới tính',
    'Khoa/Phòng/Giường',
    'Trạng thái',
    'Ưu tiên',
    'Chẩn đoán chính',
    'Giải phẫu bệnh',
    'TNM',
    'Giai đoạn',
    'Dấu ấn phân tử',
    'ECOG',
    'Bệnh nền',
    'Dị ứng',
    'Điều trị hiện tại',
    'XN khác',
    'Vấn đề hiện tại',
    'Ghi chú đi buồng',
    'Kế hoạch tiếp theo',
  ]

  const rows = patients.map((p) => {
    const age = getPatientAge(p.birthYear)
    const statusLabel = PATIENT_STATUS_MAP[p.status]?.label ?? p.status
    const biomarkers = p.diagnosis.biomarkers.map((b) => `${b.name}: ${b.value}`).join('; ')
    const treatments = [
      ...p.treatments.map(formatTreatmentOneLine),
      p.treatmentFreeNote?.trim() ? `Ghi chú ĐT: ${p.treatmentFreeNote.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' | ')
    const issues = [
      ...p.activeIssues
        .filter((i) => !i.resolved)
        .map((i) => `${i.title}${i.ctcaeGrade ? ` (G${i.ctcaeGrade})` : ''}`),
      p.activeIssuesFreeNote?.trim() || '',
    ]
      .filter(Boolean)
      .join('; ')
    const plans = p.planItems
      .filter((item) => !item.done)
      .map((item) => `${item.title}${item.dueDate ? ` (${item.dueDate})` : ''}`)
      .join('; ')

    return [
      p.patientCode,
      p.fullName,
      p.birthYear ?? '',
      age ?? '',
      p.gender ?? '',
      p.location ?? '',
      statusLabel,
      p.priority,
      p.diagnosis.primarySite ?? '',
      p.diagnosis.pathology ?? '',
      p.diagnosis.tnm ? `${p.diagnosis.tnmType ?? ''} ${p.diagnosis.tnm}`.trim() : '',
      p.diagnosis.stage ?? '',
      biomarkers,
      p.diagnosis.ecog ?? '',
      p.diagnosis.comorbidities ?? '',
      p.diagnosis.allergies ?? '',
      treatments,
      p.otherLabsNote ?? '',
      issues,
      p.pinnedRoundNote ?? '',
      plans,
    ]
      .map(escapeCsvCell)
      .join(',')
  })

  return `\uFEFF${headers.map(escapeCsvCell).join(',')}\r\n${rows.join('\r\n')}`
}

export function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function loadGeminiApiKey(): string {
  try {
    return localStorage.getItem(GEMINI_KEY) ?? ''
  } catch {
    return ''
  }
}

export function saveGeminiApiKey(key: string): void {
  try {
    const trimmed = key.trim()
    if (trimmed) {
      localStorage.setItem(GEMINI_KEY, trimmed)
    } else {
      localStorage.removeItem(GEMINI_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'dark' || saved === 'light') return saved
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark'
    }
  } catch {
    // ignore
  }
  return 'light'
}

export function applyTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_KEY, theme)
    document.documentElement.classList.toggle('dark', theme === 'dark')
  } catch {
    // ignore
  }
}
