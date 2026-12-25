import * as React from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Calendar,
  CalendarClock,
  Check,
  ClipboardCopy,
  ClipboardList,
  Edit3,
  FileUp,
  Flag,
  FlaskConical,
  Image as ImageIcon,
  MapPin,
  Pill,
  Pin,
  Plus,
  RotateCcw,
  Scissors,
  Star,
  Syringe,
  Trash2,
  Zap,
} from 'lucide-react'
import {
  ACTIVE_ISSUE_PRESETS,
  BIOMARKER_PRESETS,
  PATIENT_STATUS_LIST,
  PATIENT_STATUS_MAP,
  PLAN_PRESETS,
  RESPONSE_LABELS,
  RT_TECHNIQUE_PRESETS,
  TUMOR_MARKER_PRESETS,
  type ActiveIssue,
  type BiomarkerItem,
  type ImagingEntry,
  type LabPanel,
  type MarginStatus,
  type Patient,
  type PatientStatus,
  type PlanItem,
  type ResponseEvaluation,
  type TreatmentEvent,
  type TreatmentModality,
  type TumorMarkerEntry,
} from '@/types/patient'
import { calculateBSA, getLabCellSeverity } from '@/lib/clinicalCalculators'
import {
  compareDueDate,
  formatShortDate,
  generateHandoverSummary,
  getPatientAge,
  getTodayIso,
} from '@/lib/handoverSummary'
import { createId } from '@/lib/storage'
import { Button, FieldLabel, Input, Select, Textarea } from '@/components/ui/primitives'
import { MarkerSparkline } from '@/components/ui/Sparkline'
import { cn } from '@/lib/utils'

export function PatientDetailView({
  patient,
  onBack,
  onUpdate,
  onEditFull,
  onDelete,
  onOpenImport,
  onOpenCalculators,
  onNotifyUndo,
}: {
  patient: Patient
  onBack: () => void
  onUpdate: (updated: Patient) => void
  onEditFull: () => void
  onDelete: () => void
  onOpenImport: () => void
  onOpenCalculators: () => void
  onNotifyUndo: (message: string, undoAction: () => void) => void
}) {
  const [copiedMode, setCopiedMode] = React.useState<'brief' | 'tumor-board' | null>(null)
  const [confirmDelete, setConfirmDelete] = React.useState(false)

  // Quick inline panels
  const [noteFormMode, setNoteFormMode] = React.useState<'closed' | 'append' | 'edit'>('closed')
  const [noteDraft, setNoteDraft] = React.useState('')

  const [showAddIssue, setShowAddIssue] = React.useState(false)
  const [issueTitle, setIssueTitle] = React.useState('')
  const [issueGrade, setIssueGrade] = React.useState('')
  const [issueNote, setIssueNote] = React.useState('')

  const [showAddTodayTask, setShowAddTodayTask] = React.useState(false)
  const [todayTaskTitle, setTodayTaskTitle] = React.useState('')

  const [showAddPlan, setShowAddPlan] = React.useState(false)
  const [planTitle, setPlanTitle] = React.useState('')
  const [planDate, setPlanDate] = React.useState('')

  const [showAddBiomarker, setShowAddBiomarker] = React.useState(false)
  const [bmName, setBmName] = React.useState('ER')
  const [bmValue, setBmValue] = React.useState('')
  const [bmHighlight, setBmHighlight] = React.useState<BiomarkerItem['highlight']>('positive')

  const [showAddTreatment, setShowAddTreatment] = React.useState<TreatmentModality | null>(null)
  const [showAddMarker, setShowAddMarker] = React.useState(false)
  const [showAddLab, setShowAddLab] = React.useState(false)
  const [showAddImaging, setShowAddImaging] = React.useState(false)

  React.useEffect(() => {
    setNoteFormMode('closed')
    setShowAddIssue(false)
    setShowAddTodayTask(false)
    setShowAddPlan(false)
  }, [patient.id])

  const patchPatient = React.useCallback(
    (partial: Partial<Patient>) => {
      onUpdate({
        ...patient,
        ...partial,
        updatedAt: new Date().toISOString(),
      })
    },
    [onUpdate, patient],
  )

  const age = getPatientAge(patient.birthYear)
  const bsa =
    patient.weightKg && patient.heightCm
      ? calculateBSA(patient.weightKg, patient.heightCm)
      : null
  const statusMeta = PATIENT_STATUS_MAP[patient.status]

  const cyclePriority = () => {
    const next =
      patient.priority === 'normal'
        ? 'starred'
        : patient.priority === 'starred'
          ? 'urgent'
          : 'normal'
    patchPatient({ priority: next })
  }

  const handleCopySummary = (mode: 'brief' | 'tumor-board') => {
    const text = generateHandoverSummary(patient, mode)
    navigator.clipboard?.writeText(text).catch(() => {})
    setCopiedMode(mode)
    setTimeout(() => setCopiedMode(null), 1800)
  }

  /* ---- Quick Note Actions ---- */
  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault()
    const val = noteDraft.trim()
    if (noteFormMode === 'append') {
      if (!val) return
      const existing = patient.pinnedRoundNote?.trim()
      patchPatient({
        pinnedRoundNote: existing ? `${existing}\n• ${val}` : val,
        pinnedRoundNoteUpdatedAt: new Date().toISOString(),
      })
    } else {
      patchPatient({
        pinnedRoundNote: val,
        pinnedRoundNoteUpdatedAt: new Date().toISOString(),
      })
    }
    setNoteDraft('')
    setNoteFormMode('closed')
  }

  const handleResetNote = () => {
    if (!patient.pinnedRoundNote?.trim()) return
    const snapshot = patient
    patchPatient({ pinnedRoundNote: '', pinnedRoundNoteUpdatedAt: new Date().toISOString() })
    onNotifyUndo('Đã làm mới Ghi chú nhanh.', () => onUpdate(snapshot))
  }

  /* ---- Active Issues Actions ---- */
  const handleAddIssue = (e: React.FormEvent) => {
    e.preventDefault()
    if (!issueTitle.trim()) return
    const item: ActiveIssue = {
      id: createId('iss'),
      title: issueTitle.trim(),
      ctcaeGrade: issueGrade ? (Number(issueGrade) as 1 | 2 | 3 | 4 | 5) : undefined,
      category: 'toxicity',
      note: issueNote.trim() || undefined,
      resolved: false,
      updatedAt: new Date().toISOString(),
    }
    patchPatient({ activeIssues: [item, ...patient.activeIssues] })
    setIssueTitle('')
    setIssueGrade('')
    setIssueNote('')
    setShowAddIssue(false)
  }

  const handleResetIssues = () => {
    if (patient.activeIssues.length === 0 && !patient.activeIssuesFreeNote?.trim()) return
    const snapshot = patient
    patchPatient({ activeIssues: [], activeIssuesFreeNote: '' })
    onNotifyUndo('Đã làm mới danh sách Vấn đề hiện tại.', () => onUpdate(snapshot))
  }

  /* ---- Today's Tasks & Upcoming Plan ---- */
  const isTodayOrOverdue = (p: PlanItem) => {
    const state = compareDueDate(p.dueDate)
    return state === 'today' || state === 'overdue'
  }

  const todayTasks = React.useMemo(
    () =>
      patient.planItems
        .filter(isTodayOrOverdue)
        .sort((a, b) => Number(a.done) - Number(b.done)),
    [patient.planItems],
  )

  const upcomingPlans = React.useMemo(
    () =>
      patient.planItems
        .filter((p) => !isTodayOrOverdue(p))
        .sort((a, b) => {
          if (a.done !== b.done) return a.done ? 1 : -1
          return (a.dueDate || '9999').localeCompare(b.dueDate || '9999')
        }),
    [patient.planItems],
  )

  const handleAddTodayTask = (e?: React.FormEvent, presetTitle?: string) => {
    e?.preventDefault()
    const title = (presetTitle ?? todayTaskTitle).trim()
    if (!title) return
    const item: PlanItem = {
      id: createId('pl'),
      title,
      dueDate: getTodayIso(),
      done: false,
    }
    patchPatient({ planItems: [item, ...patient.planItems] })
    setTodayTaskTitle('')
    if (!presetTitle) setShowAddTodayTask(false)
  }

  const handleResetTodayTasks = () => {
    if (todayTasks.length === 0) return
    const snapshot = patient
    patchPatient({ planItems: patient.planItems.filter((p) => !isTodayOrOverdue(p)) })
    onNotifyUndo('Đã làm mới Việc cần làm hôm nay.', () => onUpdate(snapshot))
  }

  const handleAddUpcomingPlan = (e?: React.FormEvent, presetTitle?: string) => {
    e?.preventDefault()
    const title = (presetTitle ?? planTitle).trim()
    if (!title) return
    const item: PlanItem = {
      id: createId('pl'),
      title,
      dueDate: planDate || undefined,
      done: false,
    }
    patchPatient({ planItems: [item, ...patient.planItems] })
    setPlanTitle('')
    setPlanDate('')
    if (!presetTitle) setShowAddPlan(false)
  }

  const handleResetUpcomingPlans = () => {
    if (upcomingPlans.length === 0) return
    const snapshot = patient
    patchPatient({ planItems: patient.planItems.filter(isTodayOrOverdue) })
    onNotifyUndo('Đã làm mới Kế hoạch tiếp theo.', () => onUpdate(snapshot))
  }

  const handleTogglePlan = (id: string) => {
    patchPatient({
      planItems: patient.planItems.map((p) => (p.id === id ? { ...p, done: !p.done } : p)),
    })
  }

  const handleDeletePlan = (id: string) => {
    patchPatient({ planItems: patient.planItems.filter((p) => p.id !== id) })
  }

  /* ---- Biomarkers & Treatments ---- */
  const handleAddBiomarker = (e: React.FormEvent) => {
    e.preventDefault()
    if (!bmName.trim() || !bmValue.trim()) return
    const next: BiomarkerItem = {
      id: createId('bm'),
      name: bmName.trim(),
      value: bmValue.trim(),
      highlight: bmHighlight,
    }
    patchPatient({
      diagnosis: {
        ...patient.diagnosis,
        biomarkers: [...patient.diagnosis.biomarkers, next],
      },
    })
    setBmValue('')
    setShowAddBiomarker(false)
  }

  const handleIncrementTreatment = (id: string, delta: number) => {
    patchPatient({
      treatments: patient.treatments.map((t) => {
        if (t.id !== id) return t
        if (t.modality === 'systemic') {
          return {
            ...t,
            cyclesCompleted: Math.max(0, (t.cyclesCompleted ?? 0) + delta),
            lastCycleDate: delta > 0 ? getTodayIso() : t.lastCycleDate,
          }
        }
        if (t.modality === 'radiotherapy') {
          return {
            ...t,
            fractionsCompleted: Math.max(0, (t.fractionsCompleted ?? 0) + delta),
          }
        }
        return t
      }),
    })
  }

  const markerGroups = React.useMemo(() => {
    const map = new Map<string, TumorMarkerEntry[]>()
    for (const m of patient.tumorMarkers) {
      const list = map.get(m.name) ?? []
      list.push(m)
      map.set(m.name, list)
    }
    return Array.from(map.entries())
  }, [patient.tumorMarkers])

  const sortedLabs = React.useMemo(
    () => [...patient.labs].sort((a, b) => b.date.localeCompare(a.date)),
    [patient.labs],
  )
  const latestLab = sortedLabs[0]
  const latestAnc =
    latestLab?.anc ??
    (latestLab?.wbc !== undefined && latestLab?.neutrophilPct !== undefined
      ? Math.round(((latestLab.wbc * latestLab.neutrophilPct) / 100) * 100) / 100
      : undefined)

  const sortedImaging = React.useMemo(
    () => [...patient.imaging].sort((a, b) => b.date.localeCompare(a.date)),
    [patient.imaging],
  )
  const openIssues = patient.activeIssues.filter((i) => !i.resolved)
  const resolvedIssues = patient.activeIssues.filter((i) => i.resolved)

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="space-y-4">
      {/* Top Patient Header Bar */}
      <div className="clinical-card rounded-xl p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button variant="outline" size="sm" onClick={onBack} className="shrink-0">
              <ArrowLeft className="h-4 w-4" />
              Bảng BN
            </Button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-tight">
                  {patient.fullName}
                </h2>
                {patient.patientCode && (
                  <span className="font-mono-num rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {patient.patientCode}
                  </span>
                )}
                {(age !== null || patient.gender) && (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {[age !== null ? `${age}T` : null, patient.gender].filter(Boolean).join('/')}
                  </span>
                )}
                {patient.location && (
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                    <MapPin className="h-3 w-3 text-slate-400" />
                    {patient.location}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Đổi trạng thái điều trị"
              value={patient.status}
              onChange={(e) => patchPatient({ status: e.target.value as PatientStatus })}
              className={cn(
                'h-8 rounded-lg border px-2 text-xs font-semibold cursor-pointer focus:outline-none',
                statusMeta.badgeClass,
              )}
            >
              {PATIENT_STATUS_LIST.map((st) => (
                <option
                  key={st.value}
                  value={st.value}
                  className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                >
                  {st.label}
                </option>
              ))}
            </select>

            <Button
              variant="outline"
              size="icon"
              onClick={cyclePriority}
              title="Đổi ưu tiên (Bình thường → Sao → Cờ đỏ)"
              className="h-8 w-8"
            >
              {patient.priority === 'urgent' ? (
                <Flag className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />
              ) : patient.priority === 'starred' ? (
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
              ) : (
                <Star className="h-3.5 w-3.5 text-slate-400" />
              )}
            </Button>

            <Button
              variant="outline"
              size="xs"
              className="h-8"
              onClick={() => handleCopySummary('brief')}
            >
              {copiedMode === 'brief' ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <ClipboardCopy className="h-3.5 w-3.5" />
              )}
              Giao ban
            </Button>

            <Button
              variant="outline"
              size="xs"
              className="h-8"
              onClick={() => handleCopySummary('tumor-board')}
            >
              {copiedMode === 'tumor-board' ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <ClipboardCopy className="h-3.5 w-3.5" />
              )}
              Hội chẩn
            </Button>

            <Button variant="outline" size="xs" className="h-8" onClick={onOpenImport}>
              <FileUp className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              Đọc file
            </Button>

            <Button
              variant="outline"
              size="xs"
              className="h-8"
              onClick={onOpenCalculators}
              title="Tính BSA / CrCl / ANC"
            >
              <Calculator className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
              Tính nhanh
            </Button>

            <Button variant="secondary" size="xs" className="h-8" onClick={onEditFull}>
              <Edit3 className="h-3.5 w-3.5" />
              Sửa HS
            </Button>
          </div>
        </div>

        {patient.diagnosis.allergies && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-200">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>
              <strong>Dị ứng:</strong> {patient.diagnosis.allergies}
            </span>
          </div>
        )}

        {/* Quick Section Jump Strip */}
        <div className="mt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-slate-100 pt-2.5 dark:border-slate-800">
          {[
            { id: 'sec-note', label: 'Ghi chú nhanh' },
            { id: 'sec-issues', label: `Vấn đề (${openIssues.length})` },
            { id: 'sec-today', label: `Việc hôm nay (${todayTasks.filter((t) => !t.done).length})` },
            { id: 'sec-plan', label: `Kế hoạch (${upcomingPlans.filter((t) => !t.done).length})` },
            { id: 'sec-treatment', label: `Điều trị (${patient.treatments.length})` },
            { id: 'sec-labs', label: 'Cận lâm sàng & XN khác' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollToSection(item.id)}
              className="shrink-0 rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-sky-50 hover:text-sky-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-sky-950/60 dark:hover:text-sky-300 cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* 2-Column Clinical Split Layout */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 items-start">
        {/* LEFT COLUMN (4/12): Stable Oncology Profile + Latest Labs Snapshot */}
        <aside className="space-y-4 xl:col-span-4 xl:sticky xl:top-18">
          {/* Card 1: Diagnosis & Molecular Summary Sheet */}
          <section className="clinical-card rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 dark:border-slate-800">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Tóm tắt Chẩn đoán
              </h3>
              <button
                type="button"
                onClick={onEditFull}
                className="text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400 cursor-pointer"
              >
                Chỉnh sửa
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <div className="text-[11px] text-slate-400">Chẩn đoán chính</div>
                <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                  {patient.diagnosis.primarySite || (
                    <span className="italic font-normal text-slate-400">Chưa có</span>
                  )}
                </div>
                {(patient.diagnosis.pathology || patient.diagnosis.histologicGrade) && (
                  <div className="mt-0.5 text-slate-600 dark:text-slate-300">
                    {[patient.diagnosis.pathology, patient.diagnosis.histologicGrade]
                      .filter(Boolean)
                      .join(' • ')}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <MiniStat
                  label={patient.diagnosis.tnmType || 'TNM'}
                  value={patient.diagnosis.tnm || '—'}
                  mono
                />
                <MiniStat
                  label="Giai đoạn"
                  value={patient.diagnosis.stage ? `GĐ ${patient.diagnosis.stage}` : '—'}
                  accent="sky"
                />
                <MiniStat
                  label="ECOG / KPS"
                  value={
                    patient.diagnosis.ecog !== undefined
                      ? `PS ${patient.diagnosis.ecog}`
                      : patient.diagnosis.kps !== undefined
                        ? `${patient.diagnosis.kps}%`
                        : '—'
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <MiniStat label="Dòng điều trị" value={patient.diagnosis.lineOfTherapy || '—'} />
                <MiniStat
                  label="BSA / Thể trạng"
                  value={bsa !== null ? `${bsa} m²` : '—'}
                  sub={
                    patient.weightKg || patient.heightCm
                      ? `${patient.weightKg ?? '?'}kg • ${patient.heightCm ?? '?'}cm`
                      : undefined
                  }
                />
              </div>

              {patient.diagnosis.comorbidities && (
                <div className="rounded-lg bg-slate-50 px-2.5 py-2 dark:bg-slate-800/50">
                  <span className="text-[10px] font-semibold uppercase text-slate-400">
                    Bệnh nền:{' '}
                  </span>
                  <span className="text-slate-700 dark:text-slate-200">
                    {patient.diagnosis.comorbidities}
                  </span>
                </div>
              )}

              {/* Biomarkers */}
              <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Dấu ấn phân tử / HMMD
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddBiomarker((s) => !s)}
                    className="inline-flex items-center gap-0.5 rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    Thêm
                  </button>
                </div>

                {showAddBiomarker && (
                  <form
                    onSubmit={handleAddBiomarker}
                    className="mb-2 space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-800/50"
                  >
                    <div className="grid grid-cols-2 gap-1.5">
                      <Input
                        list="detail-bm-presets"
                        className="h-8 text-xs"
                        value={bmName}
                        onChange={(e) => setBmName(e.target.value)}
                        placeholder="Tên (EGFR...)"
                      />
                      <datalist id="detail-bm-presets">
                        {BIOMARKER_PRESETS.map((p) => (
                          <option key={p} value={p} />
                        ))}
                      </datalist>
                      <Select
                        className="h-8 text-xs"
                        value={bmHighlight}
                        onChange={(e) =>
                          setBmHighlight(e.target.value as BiomarkerItem['highlight'])
                        }
                      >
                        <option value="positive">Dương (+)</option>
                        <option value="negative">Âm (-)</option>
                        <option value="neutral">Khác</option>
                      </Select>
                    </div>
                    <div className="flex gap-1.5">
                      <Input
                        className="h-8 text-xs flex-1"
                        value={bmValue}
                        onChange={(e) => setBmValue(e.target.value)}
                        placeholder="Kết quả (VD: 3+, TPS 40%)"
                      />
                      <Button type="submit" size="xs" className="h-8">
                        Lưu
                      </Button>
                    </div>
                  </form>
                )}

                {patient.diagnosis.biomarkers.length === 0 ? (
                  <p className="italic text-slate-400">Chưa có dữ liệu SHPT.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {patient.diagnosis.biomarkers.map((bm) => (
                      <span
                        key={bm.id}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium',
                          bm.highlight === 'positive'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : bm.highlight === 'negative'
                              ? 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              : 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800/60 dark:bg-indigo-950/50 dark:text-indigo-300',
                        )}
                      >
                        <strong>{bm.name}:</strong> {bm.value}
                        <button
                          type="button"
                          onClick={() =>
                            patchPatient({
                              diagnosis: {
                                ...patient.diagnosis,
                                biomarkers: patient.diagnosis.biomarkers.filter(
                                  (x) => x.id !== bm.id,
                                ),
                              },
                            })
                          }
                          className="opacity-50 hover:opacity-100 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Card 2: Latest Lab Snapshot */}
          <section className="clinical-card rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  XN máu gần nhất
                </h3>
                {latestLab && (
                  <span className="font-mono-num text-[11px] text-slate-400">
                    Ngày {formatShortDate(latestLab.date)}
                  </span>
                )}
              </div>
              <Button variant="outline" size="xs" onClick={() => setShowAddLab((s) => !s)}>
                <Plus className="h-3 w-3" />
                Thêm XN
              </Button>
            </div>

            {latestLab ? (
              <div className="grid grid-cols-3 gap-2">
                <LabTile
                  label="WBC"
                  value={latestLab.wbc}
                  severity={getLabCellSeverity('wbc', latestLab.wbc)}
                />
                <LabTile
                  label="ANC"
                  value={latestAnc}
                  severity={getLabCellSeverity('anc', latestAnc)}
                />
                <LabTile
                  label="Hb"
                  value={latestLab.hb}
                  severity={getLabCellSeverity('hb', latestLab.hb)}
                />
                <LabTile
                  label="PLT"
                  value={latestLab.plt}
                  severity={getLabCellSeverity('plt', latestLab.plt)}
                />
                <LabTile
                  label="Cr / eGFR"
                  text={
                    latestLab.creatinine !== undefined || latestLab.egfr !== undefined
                      ? `${latestLab.creatinine ?? '-'}/${latestLab.egfr ?? '-'}`
                      : '—'
                  }
                  severity={getLabCellSeverity('creatinine', latestLab.creatinine)}
                />
                <LabTile
                  label="AST / ALT"
                  text={
                    latestLab.ast !== undefined || latestLab.alt !== undefined
                      ? `${latestLab.ast ?? '-'}/${latestLab.alt ?? '-'}`
                      : '—'
                  }
                  severity={
                    getLabCellSeverity('ast', latestLab.ast) === 'danger' ||
                    getLabCellSeverity('alt', latestLab.alt) === 'danger'
                      ? 'danger'
                      : getLabCellSeverity('ast', latestLab.ast) === 'warning' ||
                          getLabCellSeverity('alt', latestLab.alt) === 'warning'
                        ? 'warning'
                        : 'normal'
                  }
                />
              </div>
            ) : (
              <p className="text-xs italic text-slate-400">Chưa có xét nghiệm huyết học/sinh hóa.</p>
            )}

            {patient.otherLabsNote?.trim() && (
              <div className="rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] dark:bg-slate-800/50">
                <span className="font-semibold text-slate-500 dark:text-slate-400">XN khác: </span>
                <span className="whitespace-pre-line text-slate-700 dark:text-slate-200">
                  {patient.otherLabsNote}
                </span>
              </div>
            )}
          </section>
        </aside>

        {/* RIGHT COLUMN (8/12): Daily Rounds Workspace */}
        <div className="space-y-4 xl:col-span-8">
          {/* 1 & 2: Quick Note + Active Issues */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Ghi chú nhanh */}
            <section id="sec-note" className="clinical-card rounded-xl p-4 space-y-2.5 scroll-mt-20">
              <SectionHeader
                icon={<Pin className="h-4 w-4 text-sky-600 dark:text-sky-400" />}
                title="Ghi chú nhanh"
                onAdd={() => {
                  setNoteDraft('')
                  setNoteFormMode('append')
                }}
                onReset={handleResetNote}
                canReset={Boolean(patient.pinnedRoundNote?.trim())}
                extraAction={
                  patient.pinnedRoundNote?.trim() ? (
                    <button
                      type="button"
                      onClick={() => {
                        setNoteDraft(patient.pinnedRoundNote ?? '')
                        setNoteFormMode('edit')
                      }}
                      className="rounded-md px-1.5 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Sửa
                    </button>
                  ) : null
                }
              />

              {noteFormMode !== 'closed' && (
                <form
                  onSubmit={handleSaveNote}
                  className="space-y-2 rounded-lg border border-sky-200 bg-sky-50/40 p-2.5 dark:border-sky-900/60 dark:bg-sky-950/20"
                >
                  <Textarea
                    rows={3}
                    autoFocus
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder={
                      noteFormMode === 'append'
                        ? 'Nhập dòng ghi chú bổ sung nhanh...'
                        : 'Chỉnh sửa toàn bộ ghi chú đi buồng...'
                    }
                  />
                  <div className="flex justify-end gap-1.5">
                    <Button variant="ghost" size="xs" onClick={() => setNoteFormMode('closed')}>
                      Hủy
                    </Button>
                    <Button type="submit" size="xs">
                      {noteFormMode === 'append' ? 'Thêm ghi chú' : 'Lưu thay đổi'}
                    </Button>
                  </div>
                </form>
              )}

              {patient.pinnedRoundNote?.trim() ? (
                <div className="whitespace-pre-line rounded-lg bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-800 dark:bg-slate-800/50 dark:text-slate-100">
                  {patient.pinnedRoundNote}
                </div>
              ) : (
                <p className="text-xs italic text-slate-400 py-1">
                  Chưa có ghi chú. Bấm <strong>+ Thêm</strong> để ghi nhanh khi đi buồng.
                </p>
              )}
            </section>

            {/* Vấn đề hiện tại + Ô nhập tự do */}
            <section id="sec-issues" className="clinical-card rounded-xl p-4 space-y-2.5 scroll-mt-20">
              <SectionHeader
                icon={<Activity className="h-4 w-4 text-amber-600 dark:text-amber-400" />}
                title="Vấn đề hiện tại"
                count={openIssues.length}
                onAdd={() => setShowAddIssue((s) => !s)}
                onReset={handleResetIssues}
                canReset={
                  patient.activeIssues.length > 0 || Boolean(patient.activeIssuesFreeNote?.trim())
                }
              />

              {showAddIssue && (
                <form
                  onSubmit={handleAddIssue}
                  className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/40 p-2.5 dark:border-amber-900/60 dark:bg-amber-950/20"
                >
                  <div className="flex flex-wrap gap-1">
                    {ACTIVE_ISSUE_PRESETS.slice(0, 6).map((preset) => (
                      <button
                        key={preset.title}
                        type="button"
                        onClick={() => setIssueTitle(preset.title)}
                        className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-600 hover:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
                      >
                        {preset.title}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <Input
                      autoFocus
                      className="col-span-2 h-8 text-xs"
                      placeholder="Triệu chứng / độc tính..."
                      value={issueTitle}
                      onChange={(e) => setIssueTitle(e.target.value)}
                    />
                    <Select
                      className="h-8 text-xs"
                      value={issueGrade}
                      onChange={(e) => setIssueGrade(e.target.value)}
                    >
                      <option value="">CTCAE</option>
                      <option value="1">G1</option>
                      <option value="2">G2</option>
                      <option value="3">G3</option>
                      <option value="4">G4</option>
                      <option value="5">G5</option>
                    </Select>
                  </div>
                  <Input
                    className="h-8 text-xs"
                    placeholder="Ghi chú xử trí (tùy chọn)..."
                    value={issueNote}
                    onChange={(e) => setIssueNote(e.target.value)}
                  />
                  <div className="flex justify-end gap-1.5">
                    <Button variant="ghost" size="xs" onClick={() => setShowAddIssue(false)}>
                      Hủy
                    </Button>
                    <Button type="submit" size="xs">
                      Lưu
                    </Button>
                  </div>
                </form>
              )}

              {openIssues.length > 0 && (
                <div className="space-y-1.5">
                  {openIssues.map((iss) => (
                    <div
                      key={iss.id}
                      className="flex items-start justify-between gap-2 rounded-lg bg-amber-50/70 px-2.5 py-2 text-xs dark:bg-amber-950/30"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            {iss.title}
                          </span>
                          {iss.ctcaeGrade && (
                            <span
                              className={cn(
                                'font-mono-num rounded px-1.5 py-0.2 text-[10px] font-bold',
                                iss.ctcaeGrade >= 3
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-amber-200 text-amber-900 dark:bg-amber-900 dark:text-amber-200',
                              )}
                            >
                              G{iss.ctcaeGrade}
                            </span>
                          )}
                        </div>
                        {iss.note && (
                          <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                            {iss.note}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            patchPatient({
                              activeIssues: patient.activeIssues.map((x) =>
                                x.id === iss.id ? { ...x, resolved: true } : x,
                              ),
                            })
                          }
                          title="Đánh dấu ổn định"
                          className="rounded p-1 text-emerald-600 hover:bg-emerald-100 dark:hover:bg-emerald-950 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patchPatient({
                              activeIssues: patient.activeIssues.filter((x) => x.id !== iss.id),
                            })
                          }
                          title="Xóa"
                          className="rounded p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {resolvedIssues.length > 0 && (
                <div className="text-[11px] text-slate-400">
                  Đã ổn:{' '}
                  {resolvedIssues.map((i) => (
                    <button
                      key={i.id}
                      type="button"
                      onClick={() =>
                        patchPatient({
                          activeIssues: patient.activeIssues.map((x) =>
                            x.id === i.id ? { ...x, resolved: false } : x,
                          ),
                        })
                      }
                      className="mr-2 underline decoration-dotted hover:text-slate-600 cursor-pointer"
                    >
                      {i.title}
                    </button>
                  ))}
                </div>
              )}

              {/* Ô nhập tự do cho Vấn đề hiện tại */}
              <FreeTextNoteBox
                key={`issue-free-${patient.id}`}
                label="Ghi chú tự do vấn đề hiện tại"
                value={patient.activeIssuesFreeNote ?? ''}
                placeholder="Nhập tự do triệu chứng, diễn tiến lâm sàng, biến chứng, xử trí..."
                onCommit={(val) => patchPatient({ activeIssuesFreeNote: val })}
              />
            </section>
          </div>

          {/* 3 & 4: Today's Tasks + Next Plan */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Việc cần làm hôm nay (ô tích ở sau mỗi công việc) */}
            <section id="sec-today" className="clinical-card rounded-xl p-4 space-y-2.5 scroll-mt-20">
              <SectionHeader
                icon={<CalendarClock className="h-4 w-4 text-rose-500" />}
                title="Việc cần làm hôm nay"
                count={todayTasks.filter((t) => !t.done).length}
                onAdd={() => setShowAddTodayTask((s) => !s)}
                onReset={handleResetTodayTasks}
                canReset={todayTasks.length > 0}
              />

              {showAddTodayTask && (
                <form
                  onSubmit={handleAddTodayTask}
                  className="space-y-2 rounded-lg border border-sky-200 bg-sky-50/40 p-2.5 dark:border-sky-900/60 dark:bg-sky-950/20"
                >
                  <div className="flex flex-wrap gap-1">
                    {PLAN_PRESETS.slice(0, 4).map((p) => (
                      <button
                        key={p.title}
                        type="button"
                        onClick={() => handleAddTodayTask(undefined, p.title)}
                        className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-600 hover:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
                      >
                        + {p.title}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <Input
                      autoFocus
                      className="h-8 text-xs flex-1"
                      placeholder="Thêm đầu việc cần xử lý hôm nay..."
                      value={todayTaskTitle}
                      onChange={(e) => setTodayTaskTitle(e.target.value)}
                    />
                    <Button type="submit" size="xs" className="h-8">
                      Thêm
                    </Button>
                  </div>
                </form>
              )}

              {todayTasks.length === 0 ? (
                <p className="text-xs italic text-slate-400 py-1">
                  Không có việc đến hạn hôm nay / quá hạn.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {todayTasks.map((item) => (
                    <ChecklistRow
                      key={item.id}
                      item={item}
                      onToggle={() => handleTogglePlan(item.id)}
                      onDelete={() => handleDeletePlan(item.id)}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Kế hoạch tiếp theo */}
            <section id="sec-plan" className="clinical-card rounded-xl p-4 space-y-2.5 scroll-mt-20">
              <SectionHeader
                icon={<ClipboardList className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
                title="Kế hoạch tiếp theo"
                count={upcomingPlans.filter((t) => !t.done).length}
                onAdd={() => setShowAddPlan((s) => !s)}
                onReset={handleResetUpcomingPlans}
                canReset={upcomingPlans.length > 0}
              />

              {showAddPlan && (
                <form
                  onSubmit={handleAddUpcomingPlan}
                  className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/40 p-2.5 dark:border-emerald-900/60 dark:bg-emerald-950/20"
                >
                  <div className="flex flex-wrap gap-1">
                    {PLAN_PRESETS.slice(2).map((p) => (
                      <button
                        key={p.title}
                        type="button"
                        onClick={() => handleAddUpcomingPlan(undefined, p.title)}
                        className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-600 hover:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
                      >
                        + {p.title}
                      </button>
                    ))}
                  </div>
                  <Input
                    autoFocus
                    className="h-8 text-xs"
                    placeholder="Kế hoạch, hẹn tái khám, hội chẩn..."
                    value={planTitle}
                    onChange={(e) => setPlanTitle(e.target.value)}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <Input
                      type="date"
                      className="h-8 w-40 font-mono-num text-xs"
                      value={planDate}
                      onChange={(e) => setPlanDate(e.target.value)}
                    />
                    <div className="flex gap-1.5">
                      <Button variant="ghost" size="xs" onClick={() => setShowAddPlan(false)}>
                        Hủy
                      </Button>
                      <Button type="submit" size="xs">
                        Thêm
                      </Button>
                    </div>
                  </div>
                </form>
              )}

              {upcomingPlans.length === 0 ? (
                <p className="text-xs italic text-slate-400 py-1">
                  Chưa có lịch hẹn / kế hoạch sắp tới.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {upcomingPlans.map((item) => (
                    <ChecklistRow
                      key={item.id}
                      item={item}
                      onToggle={() => handleTogglePlan(item.id)}
                      onDelete={() => handleDeletePlan(item.id)}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* 5: Treatment History (Added Nội khoa + Free-Text Box!) */}
          <section id="sec-treatment" className="clinical-card rounded-xl p-4 space-y-3 scroll-mt-20">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Syringe className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Quá trình điều trị ({patient.treatments.length})
                </h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button variant="outline" size="xs" onClick={() => setShowAddTreatment('medical')}>
                  <Pill className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                  + Nội khoa
                </Button>
                <Button variant="outline" size="xs" onClick={() => setShowAddTreatment('surgery')}>
                  <Scissors className="h-3 w-3 text-emerald-600" />
                  + Phẫu thuật
                </Button>
                <Button variant="outline" size="xs" onClick={() => setShowAddTreatment('systemic')}>
                  <Syringe className="h-3 w-3 text-violet-600" />
                  + Hóa chất
                </Button>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => setShowAddTreatment('radiotherapy')}
                >
                  <Zap className="h-3 w-3 text-amber-500" />
                  + Xạ trị
                </Button>
              </div>
            </div>

            {showAddTreatment && (
              <InlineTreatmentForm
                modality={showAddTreatment}
                onCancel={() => setShowAddTreatment(null)}
                onSave={(ev) => {
                  patchPatient({ treatments: [...patient.treatments, ev] })
                  setShowAddTreatment(null)
                }}
              />
            )}

            {patient.treatments.length > 0 && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {patient.treatments.map((tr) => (
                  <div
                    key={tr.id}
                    className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span
                          className={cn(
                            'rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase',
                            tr.modality === 'medical'
                              ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                              : tr.modality === 'surgery'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : tr.modality === 'systemic'
                                  ? 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300'
                                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
                          )}
                        >
                          {tr.modality === 'medical'
                            ? 'Nội khoa'
                            : tr.modality === 'surgery'
                              ? 'Phẫu thuật'
                              : tr.modality === 'systemic'
                                ? 'Hóa chất'
                                : `Xạ trị${tr.technique ? ` • ${tr.technique}` : ''}`}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {tr.modality === 'medical'
                            ? tr.title
                            : tr.modality === 'surgery'
                              ? tr.procedure
                              : tr.modality === 'systemic'
                                ? tr.regimen
                                : tr.targetRegion}
                        </span>
                        {tr.modality === 'surgery' && tr.margin && (
                          <span className="font-mono-num rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold dark:bg-slate-800">
                            {tr.margin}
                          </span>
                        )}
                        {tr.modality === 'systemic' && tr.response && (
                          <span
                            className={cn(
                              'rounded px-1.5 py-0.5 text-[10px] font-semibold',
                              tr.response === 'CR' || tr.response === 'PR'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : tr.response === 'PD'
                                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
                            )}
                          >
                            {tr.response}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {tr.modality === 'medical' && (
                          <>
                            {tr.date && <span>Ngày: {formatShortDate(tr.date)}</span>}
                            {tr.details && (
                              <span className="whitespace-pre-line text-slate-700 dark:text-slate-200">
                                {tr.details}
                              </span>
                            )}
                          </>
                        )}
                        {tr.modality === 'surgery' && (
                          <>
                            {tr.date && <span>Ngày: {formatShortDate(tr.date)}</span>}
                            {tr.lymphNodes && <span>Hạch: {tr.lymphNodes}</span>}
                          </>
                        )}
                        {tr.modality === 'systemic' && (
                          <>
                            <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-200">
                              Chu kỳ {tr.cyclesCompleted ?? 0}
                              {tr.cyclesPlanned ? `/${tr.cyclesPlanned}` : ''}
                            </span>
                            {tr.lastCycleDate && (
                              <span>Gần nhất: {formatShortDate(tr.lastCycleDate)}</span>
                            )}
                            {tr.nextCycleDate && (
                              <span className="text-sky-600 dark:text-sky-400 font-medium">
                                Hẹn CK tiếp: {formatShortDate(tr.nextCycleDate)}
                              </span>
                            )}
                          </>
                        )}
                        {tr.modality === 'radiotherapy' && (
                          <>
                            <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-200">
                              {tr.totalDoseGy ? `${tr.totalDoseGy} Gy` : ''}
                              {tr.dosePerFractionGy ? ` (${tr.dosePerFractionGy} Gy/fx)` : ''}
                              {tr.fractionsPlanned
                                ? ` • ${tr.fractionsCompleted ?? 0}/${tr.fractionsPlanned} buổi`
                                : ''}
                            </span>
                            {tr.expectedEndDate && (
                              <span>Xong dự kiến: {formatShortDate(tr.expectedEndDate)}</span>
                            )}
                          </>
                        )}
                      </div>
                      {tr.notes && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">{tr.notes}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {tr.modality === 'systemic' && (
                        <>
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => handleIncrementTreatment(tr.id, -1)}
                          >
                            -1
                          </Button>
                          <Button
                            variant="primary"
                            size="xs"
                            onClick={() => handleIncrementTreatment(tr.id, 1)}
                          >
                            +1 CK
                          </Button>
                        </>
                      )}
                      {tr.modality === 'radiotherapy' && (
                        <>
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => handleIncrementTreatment(tr.id, -1)}
                          >
                            -1
                          </Button>
                          <Button
                            variant="primary"
                            size="xs"
                            onClick={() => handleIncrementTreatment(tr.id, 1)}
                          >
                            +1 buổi
                          </Button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          patchPatient({
                            treatments: patient.treatments.filter((x) => x.id !== tr.id),
                          })
                        }
                        className="rounded p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label="Xóa"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Ô nhập tự do cho phần Điều trị (Nội khoa / Hỗ trợ / Điều chỉnh y lệnh) */}
            <FreeTextNoteBox
              key={`treat-free-${patient.id}`}
              label="Điều trị nội khoa / Ghi chú điều trị tự do"
              value={patient.treatmentFreeNote ?? ''}
              placeholder="Nhập tự do y lệnh nội khoa, giảm đau, kháng sinh, G-CSF, chống nôn, truyền dịch, dinh dưỡng..."
              onCommit={(val) => patchPatient({ treatmentFreeNote: val })}
            />
          </section>

          {/* 6: Detailed Labs, XN khác, Tumor Markers & Imaging */}
          <section id="sec-labs" className="clinical-card rounded-xl p-4 space-y-4 scroll-mt-20">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Cận lâm sàng & Chẩn đoán hình ảnh
                </h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button variant="outline" size="xs" onClick={() => setShowAddMarker((s) => !s)}>
                  <Plus className="h-3 w-3" />
                  Marker
                </Button>
                <Button variant="outline" size="xs" onClick={() => setShowAddLab((s) => !s)}>
                  <Plus className="h-3 w-3" />
                  Xét nghiệm
                </Button>
                <Button variant="outline" size="xs" onClick={() => setShowAddImaging((s) => !s)}>
                  <Plus className="h-3 w-3" />
                  CĐHA
                </Button>
                <Button variant="primary" size="xs" onClick={onOpenImport}>
                  <FileUp className="h-3 w-3" />
                  Đọc PDF/Ảnh
                </Button>
              </div>
            </div>

            {showAddMarker && (
              <InlineMarkerForm
                onCancel={() => setShowAddMarker(false)}
                onSave={(m) => {
                  patchPatient({ tumorMarkers: [...patient.tumorMarkers, m] })
                  setShowAddMarker(false)
                }}
              />
            )}
            {showAddLab && (
              <InlineLabForm
                onCancel={() => setShowAddLab(false)}
                onSave={(l) => {
                  patchPatient({ labs: [l, ...patient.labs] })
                  setShowAddLab(false)
                }}
              />
            )}
            {showAddImaging && (
              <InlineImagingForm
                onCancel={() => setShowAddImaging(false)}
                onSave={(img) => {
                  patchPatient({ imaging: [img, ...patient.imaging] })
                  setShowAddImaging(false)
                }}
              />
            )}

            {/* Tumor Markers */}
            {markerGroups.length > 0 && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {markerGroups.map(([name, entries]) => {
                  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date))
                  const latest = sorted[sorted.length - 1]
                  return (
                    <div
                      key={name}
                      className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                          {name}
                        </span>
                        <span className="font-mono-num text-[11px] text-slate-400">
                          {formatShortDate(latest.date)}
                        </span>
                      </div>
                      <MarkerSparkline
                        points={sorted.map((s) => ({ date: s.date, value: s.value }))}
                        unit={latest.unit}
                      />
                      <div className="mt-2 flex flex-wrap gap-1 border-t border-slate-200/60 pt-1.5 dark:border-slate-700/60">
                        {sorted.map((item) => (
                          <span
                            key={item.id}
                            className="font-mono-num inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 text-[10px] text-slate-600 border border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700"
                          >
                            {formatShortDate(item.date).slice(0, 5)}: <strong>{item.value}</strong>
                            <button
                              type="button"
                              onClick={() =>
                                patchPatient({
                                  tumorMarkers: patient.tumorMarkers.filter(
                                    (x) => x.id !== item.id,
                                  ),
                                })
                              }
                              className="text-slate-400 hover:text-rose-500 cursor-pointer"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {/* Full Labs History Table */}
            {sortedLabs.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] uppercase text-slate-500 dark:border-slate-800">
                      <th className="py-1.5 pr-2 font-semibold">Ngày XN</th>
                      <th className="py-1.5 px-2 font-semibold">WBC</th>
                      <th className="py-1.5 px-2 font-semibold">ANC</th>
                      <th className="py-1.5 px-2 font-semibold">Hb</th>
                      <th className="py-1.5 px-2 font-semibold">PLT</th>
                      <th className="py-1.5 px-2 font-semibold">Cr / eGFR</th>
                      <th className="py-1.5 px-2 font-semibold">AST / ALT</th>
                      <th className="py-1.5 px-2 font-semibold">Bili TP</th>
                      <th className="py-1.5 pl-2"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono-num">
                    {sortedLabs.map((l) => {
                      const anc =
                        l.anc ??
                        (l.wbc !== undefined && l.neutrophilPct !== undefined
                          ? Math.round(((l.wbc * l.neutrophilPct) / 100) * 100) / 100
                          : undefined)
                      return (
                        <tr key={l.id}>
                          <td className="py-2 pr-2 font-medium text-slate-700 dark:text-slate-200">
                            {formatShortDate(l.date)}
                          </td>
                          <LabCell value={l.wbc} severity={getLabCellSeverity('wbc', l.wbc)} />
                          <LabCell value={anc} severity={getLabCellSeverity('anc', anc)} />
                          <LabCell value={l.hb} severity={getLabCellSeverity('hb', l.hb)} />
                          <LabCell value={l.plt} severity={getLabCellSeverity('plt', l.plt)} />
                          <td className="py-2 px-2">
                            <span
                              className={severityTextClass(
                                getLabCellSeverity('creatinine', l.creatinine),
                              )}
                            >
                              {l.creatinine ?? '—'}
                            </span>
                            {l.egfr !== undefined && (
                              <span className="text-slate-400">/{l.egfr}</span>
                            )}
                          </td>
                          <td className="py-2 px-2">
                            <span className={severityTextClass(getLabCellSeverity('ast', l.ast))}>
                              {l.ast ?? '—'}
                            </span>
                            <span className="text-slate-400">/</span>
                            <span className={severityTextClass(getLabCellSeverity('alt', l.alt))}>
                              {l.alt ?? '—'}
                            </span>
                          </td>
                          <LabCell
                            value={l.bilirubinTotal}
                            severity={getLabCellSeverity('bilirubinTotal', l.bilirubinTotal)}
                          />
                          <td className="py-2 pl-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                patchPatient({ labs: patient.labs.filter((x) => x.id !== l.id) })
                              }
                              className="text-slate-400 hover:text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Ô "XN khác" nhập tự do */}
            <FreeTextNoteBox
              key={`other-labs-${patient.id}`}
              label="XN khác"
              value={patient.otherLabsNote ?? ''}
              placeholder="Nhập tự do XN khác: Đông máu (PT/INR/APTT), Điện giải đồ (Na/K/Cl), Calci, Albumin, CRP/PCT, Khí máu, Vi sinh, Nước tiểu..."
              onCommit={(val) => patchPatient({ otherLabsNote: val })}
            />

            {/* Imaging */}
            {sortedImaging.length > 0 && (
              <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <ImageIcon className="h-3.5 w-3.5" />
                  Chẩn đoán hình ảnh
                </div>
                {sortedImaging.map((img) => (
                  <div
                    key={img.id}
                    className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                          {img.modality}
                        </span>
                        {img.region && (
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            {img.region}
                          </span>
                        )}
                        <span className="font-mono-num text-[11px] text-slate-400">
                          {formatShortDate(img.date)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          patchPatient({
                            imaging: patient.imaging.filter((x) => x.id !== img.id),
                          })
                        }
                        className="text-slate-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-700 dark:text-slate-200">
                      {img.summary}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Footer Delete Bar */}
          <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white/70 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/40">
            <span className="text-slate-400">
              Cập nhật lần cuối: {formatShortDate(patient.updatedAt)}
            </span>
            {confirmDelete ? (
              <div className="flex items-center gap-2">
                <span className="font-medium text-rose-600 dark:text-rose-400">
                  Xóa hồ sơ này?
                </span>
                <Button variant="ghost" size="xs" onClick={() => setConfirmDelete(false)}>
                  Hủy
                </Button>
                <Button variant="danger" size="xs" onClick={onDelete}>
                  Xóa vĩnh viễn
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-600 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Xóa hồ sơ
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ---------- Reusable Clean Section & Free-Text Input Helpers ---------- */

function FreeTextNoteBox({
  label,
  value,
  placeholder,
  onCommit,
}: {
  label: string
  value: string
  placeholder: string
  onCommit: (next: string) => void
}) {
  const [local, setLocal] = React.useState(value)
  const [savedFlash, setSavedFlash] = React.useState(false)
  const timerRef = React.useRef<number | null>(null)
  const lastCommittedRef = React.useRef(value)

  React.useEffect(() => {
    if (value !== lastCommittedRef.current) {
      setLocal(value)
      lastCommittedRef.current = value
    }
  }, [value])

  React.useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current)
    }
  }, [])

  const flush = (nextVal: string) => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (nextVal !== lastCommittedRef.current) {
      lastCommittedRef.current = nextVal
      onCommit(nextVal)
      setSavedFlash(true)
      window.setTimeout(() => setSavedFlash(false), 1200)
    }
  }

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const nextVal = e.target.value
    setLocal(nextVal)
    if (timerRef.current) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => flush(nextVal), 300)
  }

  return (
    <div className="space-y-1 pt-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-semibold text-slate-600 dark:text-slate-300">{label}</span>
        <span className="text-[10px] text-emerald-600 dark:text-emerald-400">
          {savedFlash ? 'Đã tự lưu' : 'Tự động lưu'}
        </span>
      </div>
      <textarea
        rows={2}
        value={local}
        onChange={handleChange}
        onBlur={() => flush(local)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-300 bg-slate-50/70 px-2.5 py-2 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900 resize-y"
      />
    </div>
  )
}

function SectionHeader({
  icon,
  title,
  count,
  onAdd,
  onReset,
  canReset,
  extraAction,
}: {
  icon: React.ReactNode
  title: string
  count?: number
  onAdd: () => void
  onReset: () => void
  canReset: boolean
  extraAction?: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 dark:border-slate-800">
      <div className="flex items-center gap-1.5 min-w-0">
        {icon}
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{title}</h3>
        {count !== undefined && (
          <span className="font-mono-num rounded-full bg-slate-100 px-1.5 py-0.2 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {count}
          </span>
        )}
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {extraAction}
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center gap-0.5 rounded-md border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 cursor-pointer"
        >
          <Plus className="h-3 w-3" />
          Thêm
        </button>
        <button
          type="button"
          onClick={onReset}
          disabled={!canReset}
          title="Xóa nhanh mục này để nhập mới"
          className="inline-flex items-center gap-0.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 disabled:pointer-events-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-rose-900 dark:hover:bg-rose-950/50 dark:hover:text-rose-300 cursor-pointer"
        >
          <RotateCcw className="h-3 w-3" />
          Làm mới
        </button>
      </div>
    </div>
  )
}

/** Task row with clear completion checkbox AFTER each task */
function ChecklistRow({
  item,
  onToggle,
  onDelete,
}: {
  item: PlanItem
  onToggle: () => void
  onDelete: () => void
}) {
  const due = compareDueDate(item.dueDate)
  return (
    <div className="flex items-center justify-between gap-2.5 py-2 first:pt-0.5 last:pb-0.5">
      <div className="min-w-0 flex-1">
        <span
          className={cn(
            'text-xs leading-snug',
            item.done ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-100',
          )}
        >
          {item.title}
        </span>
        {item.dueDate && (
          <span
            className={cn(
              'ml-1.5 font-mono-num inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium align-middle',
              item.done
                ? 'bg-slate-100 text-slate-400 dark:bg-slate-800'
                : due === 'overdue'
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                  : due === 'today'
                    ? 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
            )}
          >
            <Calendar className="h-2.5 w-2.5" />
            {due === 'today' && !item.done ? 'Hôm nay' : formatShortDate(item.dueDate).slice(0, 5)}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <label
          title="Tích nếu đã hoàn thành"
          className="inline-flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer"
        >
          <input
            type="checkbox"
            checked={item.done}
            onChange={onToggle}
            aria-label={`Hoàn thành: ${item.title}`}
            className="h-4.5 w-4.5 rounded border-2 border-slate-400 accent-emerald-600 cursor-pointer"
          />
        </label>
        <button
          type="button"
          onClick={onDelete}
          className="rounded p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
          aria-label="Xóa"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}

function MiniStat({
  label,
  value,
  sub,
  mono,
  accent,
}: {
  label: string
  value: string
  sub?: string
  mono?: boolean
  accent?: 'sky'
}) {
  return (
    <div
      className={cn(
        'rounded-lg border p-2',
        accent === 'sky'
          ? 'border-sky-200/80 bg-sky-50/60 dark:border-sky-900/60 dark:bg-sky-950/30'
          : 'border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40',
      )}
    >
      <div className="text-[10px] font-medium text-slate-400 truncate">{label}</div>
      <div
        className={cn(
          'mt-0.5 text-xs font-bold text-slate-900 dark:text-white truncate',
          mono && 'font-mono-num',
          accent === 'sky' && 'text-sky-700 dark:text-sky-300',
        )}
      >
        {value}
      </div>
      {sub && <div className="text-[10px] text-slate-400 truncate">{sub}</div>}
    </div>
  )
}

function LabTile({
  label,
  value,
  text,
  severity,
}: {
  label: string
  value?: number
  text?: string
  severity: 'normal' | 'warning' | 'danger'
}) {
  return (
    <div
      className={cn(
        'rounded-lg border p-2 text-center',
        severity === 'danger'
          ? 'border-rose-200 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/30'
          : severity === 'warning'
            ? 'border-amber-200 bg-amber-50/70 dark:border-amber-900/60 dark:bg-amber-950/30'
            : 'border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40',
      )}
    >
      <div className="text-[10px] font-medium text-slate-400">{label}</div>
      <div className={cn('font-mono-num mt-0.5 text-xs font-bold', severityTextClass(severity))}>
        {text ?? (value !== undefined ? value : '—')}
      </div>
    </div>
  )
}

function severityTextClass(severity: 'normal' | 'warning' | 'danger'): string {
  if (severity === 'danger') return 'font-bold text-rose-600 dark:text-rose-400'
  if (severity === 'warning') return 'font-semibold text-amber-600 dark:text-amber-400'
  return 'text-slate-800 dark:text-slate-100'
}

function LabCell({
  value,
  severity,
}: {
  value?: number
  severity: 'normal' | 'warning' | 'danger'
}) {
  return (
    <td className={cn('py-2 px-2 whitespace-nowrap', severityTextClass(severity))}>
      {value !== undefined ? value : '—'}
    </td>
  )
}

function InlineTreatmentForm({
  modality,
  onCancel,
  onSave,
}: {
  modality: TreatmentModality
  onCancel: () => void
  onSave: (event: TreatmentEvent) => void
}) {
  const [date, setDate] = React.useState(getTodayIso())
  const [medicalTitle, setMedicalTitle] = React.useState('')
  const [medicalDetails, setMedicalDetails] = React.useState('')

  const [procedure, setProcedure] = React.useState('')
  const [margin, setMargin] = React.useState<MarginStatus>('R0')
  const [lymphNodes, setLymphNodes] = React.useState('')

  const [regimen, setRegimen] = React.useState('')
  const [cyclesCompleted, setCyclesCompleted] = React.useState('1')
  const [cyclesPlanned, setCyclesPlanned] = React.useState('6')
  const [nextCycleDate, setNextCycleDate] = React.useState('')
  const [response, setResponse] = React.useState<ResponseEvaluation>('NE')

  const [technique, setTechnique] = React.useState('VMAT')
  const [targetRegion, setTargetRegion] = React.useState('')
  const [totalDoseGy, setTotalDoseGy] = React.useState('50')
  const [dosePerFractionGy, setDosePerFractionGy] = React.useState('2')
  const [fractionsCompleted, setFractionsCompleted] = React.useState('0')
  const [fractionsPlanned, setFractionsPlanned] = React.useState('25')
  const [expectedEndDate, setExpectedEndDate] = React.useState('')

  const [notes, setNotes] = React.useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (modality === 'medical') {
      if (!medicalTitle.trim() && !medicalDetails.trim()) return
      onSave({
        id: createId('tr'),
        modality: 'medical',
        date: date || undefined,
        title: medicalTitle.trim() || 'Điều trị nội khoa',
        details: medicalDetails.trim() || undefined,
        notes: notes.trim() || undefined,
      })
    } else if (modality === 'surgery') {
      if (!procedure.trim()) return
      onSave({
        id: createId('tr'),
        modality: 'surgery',
        date: date || undefined,
        procedure: procedure.trim(),
        margin,
        lymphNodes: lymphNodes.trim() || undefined,
        notes: notes.trim() || undefined,
      })
    } else if (modality === 'systemic') {
      if (!regimen.trim()) return
      onSave({
        id: createId('tr'),
        modality: 'systemic',
        regimen: regimen.trim(),
        cyclesCompleted: cyclesCompleted ? Number(cyclesCompleted) : 0,
        cyclesPlanned: cyclesPlanned ? Number(cyclesPlanned) : undefined,
        lastCycleDate: date || undefined,
        nextCycleDate: nextCycleDate || undefined,
        response,
        notes: notes.trim() || undefined,
      })
    } else {
      if (!targetRegion.trim()) return
      onSave({
        id: createId('tr'),
        modality: 'radiotherapy',
        technique: technique.trim() || undefined,
        targetRegion: targetRegion.trim(),
        totalDoseGy: totalDoseGy ? Number(totalDoseGy) : undefined,
        dosePerFractionGy: dosePerFractionGy ? Number(dosePerFractionGy) : undefined,
        fractionsCompleted: fractionsCompleted ? Number(fractionsCompleted) : 0,
        fractionsPlanned: fractionsPlanned ? Number(fractionsPlanned) : undefined,
        startDate: date || undefined,
        expectedEndDate: expectedEndDate || undefined,
        notes: notes.trim() || undefined,
      })
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-sky-200 bg-sky-50/30 p-3 space-y-2.5 dark:border-sky-900/60 dark:bg-sky-950/20"
    >
      <div className="text-xs font-semibold text-sky-700 dark:text-sky-400">
        {modality === 'medical'
          ? 'Thêm điều trị Nội khoa'
          : modality === 'surgery'
            ? 'Thêm mốc Phẫu thuật'
            : modality === 'systemic'
              ? 'Thêm phác đồ Hóa chất / Toàn thân'
              : 'Thêm kế hoạch Xạ trị'}
      </div>

      {modality === 'medical' && (
        <div className="space-y-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <FieldLabel>Mục điều trị nội khoa *</FieldLabel>
              <Input
                autoFocus
                className="h-9 text-xs"
                value={medicalTitle}
                onChange={(e) => setMedicalTitle(e.target.value)}
                placeholder="VD: Chỉnh đau giảm nhẹ, Kháng sinh sốt giảm BC, G-CSF, Truyền máu..."
              />
            </div>
            <div>
              <FieldLabel>Ngày</FieldLabel>
              <Input
                type="date"
                className="h-9 text-xs"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>
          <div>
            <FieldLabel>Nội dung chi tiết (nhập tự do)</FieldLabel>
            <Textarea
              rows={2}
              value={medicalDetails}
              onChange={(e) => setMedicalDetails(e.target.value)}
              placeholder="Thuốc, liều dùng, đường dùng, đáp ứng..."
            />
          </div>
        </div>
      )}

      {modality === 'surgery' && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <FieldLabel>Phương pháp mổ *</FieldLabel>
            <Input
              required
              className="h-9 text-xs"
              value={procedure}
              onChange={(e) => setProcedure(e.target.value)}
              placeholder="VD: Cắt thùy phổi phải + vét hạch"
            />
          </div>
          <div>
            <FieldLabel>Ngày mổ</FieldLabel>
            <Input
              type="date"
              className="h-9 text-xs"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>Diện cắt</FieldLabel>
            <Select
              className="h-9 text-xs"
              value={margin}
              onChange={(e) => setMargin(e.target.value as MarginStatus)}
            >
              <option value="R0">R0</option>
              <option value="R1">R1</option>
              <option value="R2">R2</option>
              <option value="Rx">Rx</option>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <FieldLabel>Tình trạng hạch</FieldLabel>
            <Input
              className="h-9 text-xs"
              value={lymphNodes}
              onChange={(e) => setLymphNodes(e.target.value)}
              placeholder="VD: 2/18 hạch (+)"
            />
          </div>
        </div>
      )}

      {modality === 'systemic' && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="col-span-2 sm:col-span-4">
            <FieldLabel>Phác đồ *</FieldLabel>
            <Input
              required
              className="h-9 text-xs"
              value={regimen}
              onChange={(e) => setRegimen(e.target.value)}
              placeholder="VD: mFOLFOX6, Paclitaxel + Carboplatin..."
            />
          </div>
          <div>
            <FieldLabel>Đã truyền (CK)</FieldLabel>
            <Input
              type="number"
              min="0"
              className="h-9 text-xs"
              value={cyclesCompleted}
              onChange={(e) => setCyclesCompleted(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>Tổng dự kiến</FieldLabel>
            <Input
              type="number"
              min="1"
              className="h-9 text-xs"
              value={cyclesPlanned}
              onChange={(e) => setCyclesPlanned(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>Gần nhất</FieldLabel>
            <Input
              type="date"
              className="h-9 text-xs"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>Hẹn CK tiếp</FieldLabel>
            <Input
              type="date"
              className="h-9 text-xs"
              value={nextCycleDate}
              onChange={(e) => setNextCycleDate(e.target.value)}
            />
          </div>
          <div className="col-span-2">
            <FieldLabel>Đánh giá đáp ứng</FieldLabel>
            <Select
              className="h-9 text-xs"
              value={response}
              onChange={(e) => setResponse(e.target.value as ResponseEvaluation)}
            >
              {Object.entries(RESPONSE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </div>
        </div>
      )}

      {modality === 'radiotherapy' && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div>
            <FieldLabel>Kỹ thuật</FieldLabel>
            <Select
              className="h-9 text-xs"
              value={technique}
              onChange={(e) => setTechnique(e.target.value)}
            >
              {RT_TECHNIQUE_PRESETS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </div>
          <div className="col-span-1 sm:col-span-3">
            <FieldLabel>Vùng chiếu *</FieldLabel>
            <Input
              required
              className="h-9 text-xs"
              value={targetRegion}
              onChange={(e) => setTargetRegion(e.target.value)}
              placeholder="VD: U trực tràng + hạch chậu..."
            />
          </div>
          <div>
            <FieldLabel>Tổng liều (Gy)</FieldLabel>
            <Input
              type="number"
              step="0.1"
              className="h-9 text-xs"
              value={totalDoseGy}
              onChange={(e) => setTotalDoseGy(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>Gy/fx</FieldLabel>
            <Input
              type="number"
              step="0.1"
              className="h-9 text-xs"
              value={dosePerFractionGy}
              onChange={(e) => setDosePerFractionGy(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>Đã xạ</FieldLabel>
            <Input
              type="number"
              min="0"
              className="h-9 text-xs"
              value={fractionsCompleted}
              onChange={(e) => setFractionsCompleted(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>Tổng buổi</FieldLabel>
            <Input
              type="number"
              min="1"
              className="h-9 text-xs"
              value={fractionsPlanned}
              onChange={(e) => setFractionsPlanned(e.target.value)}
            />
          </div>
          <div className="col-span-1 sm:col-span-2">
            <FieldLabel>Bắt đầu</FieldLabel>
            <Input
              type="date"
              className="h-9 text-xs"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="col-span-1 sm:col-span-2">
            <FieldLabel>Dự kiến xong</FieldLabel>
            <Input
              type="date"
              className="h-9 text-xs"
              value={expectedEndDate}
              onChange={(e) => setExpectedEndDate(e.target.value)}
            />
          </div>
        </div>
      )}

      {modality !== 'medical' && (
        <Input
          className="h-9 text-xs"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ghi chú thêm (dung nạp, dự phòng...)"
        />
      )}
      <div className="flex justify-end gap-1.5">
        <Button variant="ghost" size="xs" onClick={onCancel}>
          Hủy
        </Button>
        <Button type="submit" size="xs">
          Lưu
        </Button>
      </div>
    </form>
  )
}

function InlineMarkerForm({
  onCancel,
  onSave,
}: {
  onCancel: () => void
  onSave: (m: TumorMarkerEntry) => void
}) {
  const [name, setName] = React.useState('CEA')
  const [value, setValue] = React.useState('')
  const [unit, setUnit] = React.useState('ng/mL')
  const [date, setDate] = React.useState(getTodayIso())

  const handleSelectPreset = (n: string) => {
    setName(n)
    const found = TUMOR_MARKER_PRESETS.find((p) => p.name === n)
    if (found) setUnit(found.defaultUnit)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const num = Number(value.replace(',', '.'))
    if (!name.trim() || !Number.isFinite(num)) return
    onSave({
      id: createId('tm'),
      name: name.trim(),
      value: num,
      unit: unit.trim() || 'ng/mL',
      date,
    })
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 sm:grid-cols-5 dark:border-slate-700 dark:bg-slate-800/40"
    >
      <div>
        <FieldLabel>Marker</FieldLabel>
        <Input
          list="detail-marker-presets"
          className="h-8 text-xs"
          value={name}
          onChange={(e) => handleSelectPreset(e.target.value)}
        />
        <datalist id="detail-marker-presets">
          {TUMOR_MARKER_PRESETS.map((p) => (
            <option key={p.name} value={p.name} />
          ))}
        </datalist>
      </div>
      <div>
        <FieldLabel>Giá trị *</FieldLabel>
        <Input
          required
          type="number"
          step="any"
          className="h-8 text-xs"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </div>
      <div>
        <FieldLabel>Đơn vị</FieldLabel>
        <Input className="h-8 text-xs" value={unit} onChange={(e) => setUnit(e.target.value)} />
      </div>
      <div>
        <FieldLabel>Ngày XN</FieldLabel>
        <Input
          type="date"
          className="h-8 text-xs"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      <div className="col-span-2 flex items-end justify-end gap-1 sm:col-span-1">
        <Button variant="ghost" size="xs" onClick={onCancel}>
          Hủy
        </Button>
        <Button type="submit" size="xs">
          Lưu
        </Button>
      </div>
    </form>
  )
}

function InlineLabForm({
  onCancel,
  onSave,
}: {
  onCancel: () => void
  onSave: (l: LabPanel) => void
}) {
  const [date, setDate] = React.useState(getTodayIso())
  const [wbc, setWbc] = React.useState('')
  const [anc, setAnc] = React.useState('')
  const [hb, setHb] = React.useState('')
  const [plt, setPlt] = React.useState('')
  const [creatinine, setCreatinine] = React.useState('')
  const [egfr, setEgfr] = React.useState('')
  const [ast, setAst] = React.useState('')
  const [alt, setAlt] = React.useState('')
  const [bili, setBili] = React.useState('')

  const parseOpt = (s: string) => {
    if (!s.trim()) return undefined
    const n = Number(s.replace(',', '.'))
    return Number.isFinite(n) ? n : undefined
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSave({
      id: createId('lab'),
      date,
      wbc: parseOpt(wbc),
      anc: parseOpt(anc),
      hb: parseOpt(hb),
      plt: parseOpt(plt),
      creatinine: parseOpt(creatinine),
      egfr: parseOpt(egfr),
      ast: parseOpt(ast),
      alt: parseOpt(alt),
      bilirubinTotal: parseOpt(bili),
    })
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/40"
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <div>
          <FieldLabel>Ngày XN</FieldLabel>
          <Input
            type="date"
            className="h-8 text-xs"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <div>
          <FieldLabel>WBC</FieldLabel>
          <Input
            type="number"
            step="any"
            className="h-8 text-xs"
            value={wbc}
            onChange={(e) => setWbc(e.target.value)}
          />
        </div>
        <div>
          <FieldLabel>ANC</FieldLabel>
          <Input
            type="number"
            step="any"
            className="h-8 text-xs"
            value={anc}
            onChange={(e) => setAnc(e.target.value)}
          />
        </div>
        <div>
          <FieldLabel>Hb</FieldLabel>
          <Input
            type="number"
            step="any"
            className="h-8 text-xs"
            value={hb}
            onChange={(e) => setHb(e.target.value)}
          />
        </div>
        <div>
          <FieldLabel>PLT</FieldLabel>
          <Input
            type="number"
            step="any"
            className="h-8 text-xs"
            value={plt}
            onChange={(e) => setPlt(e.target.value)}
          />
        </div>
        <div>
          <FieldLabel>Creatinine</FieldLabel>
          <Input
            type="number"
            step="any"
            className="h-8 text-xs"
            value={creatinine}
            onChange={(e) => setCreatinine(e.target.value)}
          />
        </div>
        <div>
          <FieldLabel>eGFR</FieldLabel>
          <Input
            type="number"
            step="any"
            className="h-8 text-xs"
            value={egfr}
            onChange={(e) => setEgfr(e.target.value)}
          />
        </div>
        <div>
          <FieldLabel>AST</FieldLabel>
          <Input
            type="number"
            step="any"
            className="h-8 text-xs"
            value={ast}
            onChange={(e) => setAst(e.target.value)}
          />
        </div>
        <div>
          <FieldLabel>ALT</FieldLabel>
          <Input
            type="number"
            step="any"
            className="h-8 text-xs"
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
          />
        </div>
        <div>
          <FieldLabel>Bili TP</FieldLabel>
          <Input
            type="number"
            step="any"
            className="h-8 text-xs"
            value={bili}
            onChange={(e) => setBili(e.target.value)}
          />
        </div>
      </div>
      <div className="flex justify-end gap-1.5">
        <Button variant="ghost" size="xs" onClick={onCancel}>
          Hủy
        </Button>
        <Button type="submit" size="xs">
          Lưu XN
        </Button>
      </div>
    </form>
  )
}

function InlineImagingForm({
  onCancel,
  onSave,
}: {
  onCancel: () => void
  onSave: (img: ImagingEntry) => void
}) {
  const [date, setDate] = React.useState(getTodayIso())
  const [modality, setModality] = React.useState<ImagingEntry['modality']>('CT')
  const [region, setRegion] = React.useState('')
  const [summary, setSummary] = React.useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!summary.trim()) return
    onSave({
      id: createId('img'),
      date,
      modality,
      region: region.trim() || undefined,
      summary: summary.trim(),
    })
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/40"
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div>
          <FieldLabel>Kỹ thuật</FieldLabel>
          <Select
            className="h-8 text-xs"
            value={modality}
            onChange={(e) => setModality(e.target.value as ImagingEntry['modality'])}
          >
            {(['CT', 'MRI', 'PET-CT', 'Siêu âm', 'X-quang', 'Xạ hình xương', 'Khác'] as const).map(
              (m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ),
            )}
          </Select>
        </div>
        <div>
          <FieldLabel>Vùng chụp</FieldLabel>
          <Input
            className="h-8 text-xs"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            placeholder="VD: Ngực - Bụng"
          />
        </div>
        <div>
          <FieldLabel>Ngày chụp</FieldLabel>
          <Input
            type="date"
            className="h-8 text-xs"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      </div>
      <Textarea
        required
        rows={2}
        value={summary}
        onChange={(e) => setSummary(e.target.value)}
        placeholder="Tóm tắt kết quả CĐHA chính..."
      />
      <div className="flex justify-end gap-1.5">
        <Button variant="ghost" size="xs" onClick={onCancel}>
          Hủy
        </Button>
        <Button type="submit" size="xs">
          Lưu CĐHA
        </Button>
      </div>
    </form>
  )
}
