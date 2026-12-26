export type PatientStatus =
  | 'inpatient'
  | 'chemo'
  | 'radio'
  | 'ccrt'
  | 'outpatient'
  | 'palliative'
  | 'discharged'

export type PriorityLevel = 'normal' | 'starred' | 'urgent'

export type Gender = 'Nam' | 'Nữ' | 'Khác'

export type TnmType = 'cTNM' | 'pTNM' | 'ypTNM'

export type TreatmentModality = 'surgery' | 'systemic' | 'radiotherapy' | 'medical'

export type ResponseEvaluation = 'CR' | 'PR' | 'SD' | 'PD' | 'NE'

export type MarginStatus = 'R0' | 'R1' | 'R2' | 'Rx'

export interface BiomarkerItem {
  id: string
  name: string
  value: string
  highlight?: 'positive' | 'negative' | 'neutral'
}

export interface DiagnosisInfo {
  primarySite?: string
  pathology?: string
  histologicGrade?: string
  tnmType?: TnmType
  tnm?: string
  stage?: string
  lineOfTherapy?: string
  biomarkers: BiomarkerItem[]
  ecog?: 0 | 1 | 2 | 3 | 4
  kps?: number
  comorbidities?: string
  allergies?: string
}

export interface SurgeryTreatment {
  id: string
  modality: 'surgery'
  date?: string
  procedure: string
  margin?: MarginStatus
  lymphNodes?: string
  notes?: string
}

export interface SystemicTreatment {
  id: string
  modality: 'systemic'
  regimen: string
  line?: string
  cyclesCompleted?: number
  cyclesPlanned?: number
  startDate?: string
  lastCycleDate?: string
  nextCycleDate?: string
  response?: ResponseEvaluation
  notes?: string
}

export interface RadiotherapyTreatment {
  id: string
  modality: 'radiotherapy'
  technique?: string
  targetRegion: string
  totalDoseGy?: number
  dosePerFractionGy?: number
  fractionsCompleted?: number
  fractionsPlanned?: number
  startDate?: string
  expectedEndDate?: string
  notes?: string
}

export interface MedicalTreatment {
  id: string
  modality: 'medical'
  date?: string
  title: string
  details?: string
  notes?: string
}

export type TreatmentEvent =
  | SurgeryTreatment
  | SystemicTreatment
  | RadiotherapyTreatment
  | MedicalTreatment

export interface TumorMarkerEntry {
  id: string
  name: string
  value: number
  unit: string
  date: string
}

export interface LabPanel {
  id: string
  date: string
  wbc?: number // G/L
  anc?: number // G/L
  neutrophilPct?: number // %
  hb?: number // g/L
  plt?: number // G/L
  creatinine?: number // µmol/L
  egfr?: number // mL/min/1.73m2
  ast?: number // U/L
  alt?: number // U/L
  bilirubinTotal?: number // µmol/L
  notes?: string
}

export interface ImagingEntry {
  id: string
  date: string
  modality: 'CT' | 'MRI' | 'PET-CT' | 'Siêu âm' | 'X-quang' | 'Xạ hình xương' | 'Khác'
  region?: string
  summary: string
}

export interface ActiveIssue {
  id: string
  title: string
  ctcaeGrade?: 1 | 2 | 3 | 4 | 5
  category?: 'toxicity' | 'symptom' | 'complication'
  note?: string
  resolved?: boolean
  updatedAt: string
}

export interface PlanItem {
  id: string
  title: string
  dueDate?: string
  category?: 'lab' | 'imaging' | 'tumor-board' | 'chemo' | 'radio' | 'followup' | 'other'
  done: boolean
  note?: string
}

export interface Patient {
  id: string
  patientCode: string
  fullName: string
  birthYear?: number
  gender?: Gender
  location?: string
  status: PatientStatus
  priority: PriorityLevel
  weightKg?: number
  heightCm?: number
  admissionDate?: string
  phone?: string
  diagnosis: DiagnosisInfo
  treatments: TreatmentEvent[]
  treatmentFreeNote?: string
  tumorMarkers: TumorMarkerEntry[]
  labs: LabPanel[]
  otherLabsNote?: string
  imaging: ImagingEntry[]
  pinnedRoundNote?: string
  pinnedRoundNoteUpdatedAt?: string
  activeIssues: ActiveIssue[]
  activeIssuesFreeNote?: string
  planItems: PlanItem[]
  createdAt: string
  updatedAt: string
}

export interface StatusMeta {
  value: PatientStatus
  label: string
  shortLabel: string
  badgeClass: string
  dotClass: string
}

export const PATIENT_STATUS_LIST: StatusMeta[] = [
  {
    value: 'inpatient',
    label: 'Đang nội trú',
    shortLabel: 'Nội trú',
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70',
    dotClass: 'bg-sky-500',
  },
  {
    value: 'chemo',
    label: 'Đang hóa chất',
    shortLabel: 'Hóa chất',
    badgeClass:
      'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/70',
    dotClass: 'bg-violet-500',
  },
  {
    value: 'radio',
    label: 'Đang xạ trị',
    shortLabel: 'Xạ trị',
    badgeClass:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
    dotClass: 'bg-amber-500',
  },
  {
    value: 'ccrt',
    label: 'Hóa xạ đồng thời (CCRT)',
    shortLabel: 'CCRT',
    badgeClass:
      'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200 dark:bg-fuchsia-950/60 dark:text-fuchsia-300 dark:border-fuchsia-800/70',
    dotClass: 'bg-fuchsia-500',
  },
  {
    value: 'outpatient',
    label: 'Ngoại trú theo dõi',
    shortLabel: 'Ngoại trú',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
    dotClass: 'bg-emerald-500',
  },
  {
    value: 'palliative',
    label: 'Chăm sóc giảm nhẹ',
    shortLabel: 'Giảm nhẹ',
    badgeClass:
      'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70',
    dotClass: 'bg-teal-500',
  },
  {
    value: 'discharged',
    label: 'Đã xuất viện',
    shortLabel: 'Xuất viện',
    badgeClass:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/70 dark:text-slate-300 dark:border-slate-700',
    dotClass: 'bg-slate-400',
  },
]

export const PATIENT_STATUS_MAP: Record<PatientStatus, StatusMeta> =
  PATIENT_STATUS_LIST.reduce(
    (acc, item) => {
      acc[item.value] = item
      return acc
    },
    {} as Record<PatientStatus, StatusMeta>,
  )

export const STAGE_OPTIONS = [
  '0',
  'I',
  'IA',
  'IB',
  'II',
  'IIA',
  'IIB',
  'III',
  'IIIA',
  'IIIB',
  'IIIC',
  'IV',
  'IVA',
  'IVB',
  'Khác',
]

export const LINE_OF_THERAPY_OPTIONS = [
  'Tân bổ trợ (Neoadjuvant)',
  'Bổ trợ (Adjuvant)',
  'Triệt căn (Definitive)',
  'Bước 1 (1L)',
  'Bước 2 (2L)',
  'Bước 3+ (3L+)',
  'Duy trì (Maintenance)',
  'Giảm nhẹ (Palliative)',
]

export const BIOMARKER_PRESETS = [
  'ER',
  'PR',
  'HER2',
  'Ki-67',
  'PD-L1',
  'EGFR',
  'ALK',
  'ROS1',
  'KRAS',
  'NRAS',
  'BRAF',
  'MSI/MMR',
  'BRCA1/2',
  'EBV',
  'HPV/p16',
]

export const TUMOR_MARKER_PRESETS: Array<{ name: string; defaultUnit: string }> = [
  { name: 'CEA', defaultUnit: 'ng/mL' },
  { name: 'CA 19-9', defaultUnit: 'U/mL' },
  { name: 'AFP', defaultUnit: 'ng/mL' },
  { name: 'PSA', defaultUnit: 'ng/mL' },
  { name: 'SCC', defaultUnit: 'ng/mL' },
  { name: 'CA-125', defaultUnit: 'U/mL' },
  { name: 'CA 15-3', defaultUnit: 'U/mL' },
  { name: 'Cyfra 21-1', defaultUnit: 'ng/mL' },
  { name: 'NSE', defaultUnit: 'ng/mL' },
  { name: 'Beta-hCG', defaultUnit: 'mIU/mL' },
  { name: 'LDH', defaultUnit: 'U/L' },
]

export const ACTIVE_ISSUE_PRESETS: Array<{
  title: string
  category: ActiveIssue['category']
}> = [
  { title: 'Hạ bạch cầu trung tính', category: 'toxicity' },
  { title: 'Sốt giảm bạch cầu', category: 'complication' },
  { title: 'Viêm niêm mạc miệng', category: 'toxicity' },
  { title: 'Viêm da xạ trị', category: 'toxicity' },
  { title: 'Đau do u', category: 'symptom' },
  { title: 'Buồn nôn / Nôn', category: 'toxicity' },
  { title: 'Thiếu máu', category: 'toxicity' },
  { title: 'Giảm tiểu cầu', category: 'toxicity' },
  { title: 'Tê bì ngoại vi', category: 'toxicity' },
  { title: 'Tiêu chảy', category: 'toxicity' },
  { title: 'Khó thở / Tràn dịch', category: 'symptom' },
  { title: 'Suy kiệt / Sụt cân', category: 'symptom' },
]

export const PLAN_PRESETS: Array<{
  title: string
  category: PlanItem['category']
}> = [
  { title: 'Làm CTM + Sinh hóa trước truyền', category: 'lab' },
  { title: 'Chụp CT đánh giá đáp ứng', category: 'imaging' },
  { title: 'Hội chẩn tiểu ban Ung bướu', category: 'tumor-board' },
  { title: 'Hẹn truyền chu kỳ hóa chất kế tiếp', category: 'chemo' },
  { title: 'Kiểm tra tiến độ & độc tính xạ trị', category: 'radio' },
  { title: 'Tái khám ngoại trú & marker', category: 'followup' },
]

export const RT_TECHNIQUE_PRESETS = [
  '3D-CRT',
  'IMRT',
  'VMAT',
  'SBRT',
  'SRS',
  'Xạ trị áp sát (Brachytherapy)',
  '2D / Giảm nhẹ',
]

export const RESPONSE_LABELS: Record<ResponseEvaluation, string> = {
  CR: 'CR (Đáp ứng hoàn toàn)',
  PR: 'PR (Đáp ứng một phần)',
  SD: 'SD (Bệnh ổn định)',
  PD: 'PD (Bệnh tiến triển)',
  NE: 'NE (Chưa đánh giá)',
}
