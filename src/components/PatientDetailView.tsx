import * as React from 'react'
import * as Tabs from '@radix-ui/react-tabs'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  ClipboardCopy,
  Edit3,
  FileUp,
  Flag,
  FlaskConical,
  Image as ImageIcon,
  MapPin,
  Pin,
  Plus,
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
import {
  calculateBSA,
  evaluateLabAlerts,
  getLabCellSeverity,
} from '@/lib/clinicalCalculators'
import {
  compareDueDate,
  formatShortDate,
  generateHandoverSummary,
  getPatientAge,
  getTodayIso,
} from '@/lib/handoverSummary'
import { createId } from '@/lib/storage'
import {
  Button,
  FieldLabel,
  Input,
  Select,
  Textarea,
} from '@/components/ui/primitives'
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
}: {
  patient: Patient
  onBack: () => void
  onUpdate: (updated: Patient) => void
  onEditFull: () => void
  onDelete: () => void
  onOpenImport: () => void
  onOpenCalculators: () => void
}) {
  const [editingNote, setEditingNote] = React.useState(false)
  const [noteDraft, setNoteDraft] = React.useState(patient.pinnedRoundNote ?? '')
  const [copiedMode, setCopiedMode] = React.useState<'brief' | 'tumor-board' | null>(null)
  const [confirmDelete, setConfirmDelete] = React.useState(false)

  // Quick add states
  const [showAddIssue, setShowAddIssue] = React.useState(false)
  const [issueTitle, setIssueTitle] = React.useState('')
  const [issueGrade, setIssueGrade] = React.useState<string>('')
  const [issueNote, setIssueNote] = React.useState('')

  const [showAddBiomarker, setShowAddBiomarker] = React.useState(false)
  const [bmName, setBmName] = React.useState('ER')
  const [bmValue, setBmValue] = React.useState('')
  const [bmHighlight, setBmHighlight] = React.useState<BiomarkerItem['highlight']>('positive')

  const [showAddTreatment, setShowAddTreatment] = React.useState<TreatmentModality | null>(null)
  const [showAddMarker, setShowAddMarker] = React.useState(false)
  const [showAddLab, setShowAddLab] = React.useState(false)
  const [showAddImaging, setShowAddImaging] = React.useState(false)

  const [newPlanTitle, setNewPlanTitle] = React.useState('')
  const [newPlanDate, setNewPlanDate] = React.useState(getTodayIso())

  React.useEffect(() => {
    setNoteDraft(patient.pinnedRoundNote ?? '')
  }, [patient.id, patient.pinnedRoundNote])

  const patchPatient = (partial: Partial<Patient>) => {
    onUpdate({
      ...patient,
      ...partial,
      updatedAt: new Date().toISOString(),
    })
  }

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

  const handleSaveNote = () => {
    patchPatient({
      pinnedRoundNote: noteDraft.trim(),
      pinnedRoundNoteUpdatedAt: new Date().toISOString(),
    })
    setEditingNote(false)
  }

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

  const handleToggleIssueResolved = (id: string) => {
    patchPatient({
      activeIssues: patient.activeIssues.map((i) =>
        i.id === id ? { ...i, resolved: !i.resolved, updatedAt: new Date().toISOString() } : i,
      ),
    })
  }

  const handleDeleteIssue = (id: string) => {
    patchPatient({ activeIssues: patient.activeIssues.filter((i) => i.id !== id) })
  }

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

  const handleDeleteBiomarker = (id: string) => {
    patchPatient({
      diagnosis: {
        ...patient.diagnosis,
        biomarkers: patient.diagnosis.biomarkers.filter((b) => b.id !== id),
      },
    })
  }

  const handleIncrementTreatment = (id: string, delta: number) => {
    patchPatient({
      treatments: patient.treatments.map((t) => {
        if (t.id !== id) return t
        if (t.modality === 'systemic') {
          const next = Math.max(0, (t.cyclesCompleted ?? 0) + delta)
          return {
            ...t,
            cyclesCompleted: next,
            lastCycleDate: delta > 0 ? getTodayIso() : t.lastCycleDate,
          }
        }
        if (t.modality === 'radiotherapy') {
          const next = Math.max(0, (t.fractionsCompleted ?? 0) + delta)
          return { ...t, fractionsCompleted: next }
        }
        return t
      }),
    })
  }

  const handleDeleteTreatment = (id: string) => {
    patchPatient({ treatments: patient.treatments.filter((t) => t.id !== id) })
  }

  const handleAddPlan = (e?: React.FormEvent, presetTitle?: string) => {
    e?.preventDefault()
    const title = (presetTitle ?? newPlanTitle).trim()
    if (!title) return
    const item: PlanItem = {
      id: createId('pl'),
      title,
      dueDate: newPlanDate || undefined,
      done: false,
    }
    patchPatient({ planItems: [item, ...patient.planItems] })
    if (!presetTitle) setNewPlanTitle('')
  }

  const handleTogglePlan = (id: string) => {
    patchPatient({
      planItems: patient.planItems.map((p) => (p.id === id ? { ...p, done: !p.done } : p)),
    })
  }

  const handleDeletePlan = (id: string) => {
    patchPatient({ planItems: patient.planItems.filter((p) => p.id !== id) })
  }

  // Group tumor markers by name for sparkline cards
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
  const latestLabAlerts = evaluateLabAlerts(sortedLabs[0])
  const sortedImaging = React.useMemo(
    () => [...patient.imaging].sort((a, b) => b.date.localeCompare(a.date)),
    [patient.imaging],
  )
  const openIssues = patient.activeIssues.filter((i) => !i.resolved)
  const resolvedIssues = patient.activeIssues.filter((i) => i.resolved)
  const openPlansCount = patient.planItems.filter((p) => !p.done).length

  return (
    <div className="space-y-4">
      {/* Sticky Top Identity & Quick Actions Bar */}
      <div className="clinical-card rounded-2xl p-3.5 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={onBack}
              aria-label="Quay lại danh sách"
              className="shrink-0 -ml-1"
            >
              <ArrowLeft className="h-4.5 w-4.5" />
            </Button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-tight">
                  {patient.fullName}
                </h2>
                {patient.patientCode && (
                  <span className="font-mono-num rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {patient.patientCode}
                  </span>
                )}
                {(age !== null || patient.gender) && (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {[age !== null ? `${age} tuổi` : null, patient.gender].filter(Boolean).join(' • ')}
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                {patient.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    {patient.location}
                  </span>
                )}
                {patient.diagnosis.tnm && (
                  <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-200">
                    {patient.diagnosis.tnmType ? `${patient.diagnosis.tnmType}: ` : ''}
                    {patient.diagnosis.tnm}
                  </span>
                )}
                {patient.diagnosis.stage && (
                  <span className="font-semibold text-sky-700 dark:text-sky-300">
                    GĐ {patient.diagnosis.stage}
                  </span>
                )}
                {patient.diagnosis.ecog !== undefined && (
                  <span>ECOG {patient.diagnosis.ecog}</span>
                )}
              </div>
            </div>
          </div>

          {/* 1-Tap Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Đổi trạng thái điều trị"
              value={patient.status}
              onChange={(e) => patchPatient({ status: e.target.value as PatientStatus })}
              className={cn(
                'h-8.5 rounded-lg border px-2.5 text-xs font-semibold cursor-pointer focus:outline-none',
                statusMeta.badgeClass,
              )}
            >
              {PATIENT_STATUS_LIST.map((st) => (
                <option key={st.value} value={st.value} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                  {st.label}
                </option>
              ))}
            </select>

            <Button
              variant="outline"
              size="icon"
              onClick={cyclePriority}
              title="Đổi ưu tiên (Bình thường → Sao → Cờ đỏ)"
              className="h-8.5 w-8.5"
            >
              {patient.priority === 'urgent' ? (
                <Flag className="h-4 w-4 fill-rose-500 text-rose-500" />
              ) : patient.priority === 'starred' ? (
                <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
              ) : (
                <Star className="h-4 w-4 text-slate-400" />
              )}
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => handleCopySummary('brief')}
              title="Copy tóm tắt giao ban 1 chạm"
            >
              {copiedMode === 'brief' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  Đã copy
                </>
              ) : (
                <>
                  <ClipboardCopy className="h-3.5 w-3.5" />
                  Giao ban
                </>
              )}
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => handleCopySummary('tumor-board')}
              title="Copy báo cáo hội chẩn tiểu ban đầy đủ"
            >
              {copiedMode === 'tumor-board' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  Đã copy HC
                </>
              ) : (
                <>
                  <ClipboardCopy className="h-3.5 w-3.5" />
                  Hội chẩn
                </>
              )}
            </Button>

            <Button variant="outline" size="sm" onClick={onOpenImport}>
              <FileUp className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span className="hidden sm:inline">Đọc file</span>
            </Button>

            <Button variant="outline" size="icon" onClick={onOpenCalculators} title="Tính BSA / CrCl / ANC" className="h-8.5 w-8.5">
              <Calculator className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            </Button>

            <Button variant="secondary" size="sm" onClick={onEditFull}>
              <Edit3 className="h-3.5 w-3.5" />
              Sửa
            </Button>
          </div>
        </div>

        {/* Allergy Red Banner */}
        {patient.diagnosis.allergies && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>
              <strong>Tiền sử dị ứng:</strong> {patient.diagnosis.allergies}
            </span>
          </div>
        )}
      </div>

      {/* Bedside Spotlight: Pinned Round Note + Active Issues (Always visible for 5-sec scan) */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {/* Pinned Round Note */}
        <section className="clinical-card rounded-2xl border-l-4 border-l-sky-500 p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-400">
              <Pin className="h-3.5 w-3.5" />
              Ghi chú đi buồng (Ghim)
            </div>
            {!editingNote && (
              <Button variant="ghost" size="xs" onClick={() => setEditingNote(true)}>
                <Edit3 className="h-3 w-3" />
                Cập nhật nhanh
              </Button>
            )}
          </div>

          {editingNote ? (
            <div className="mt-2 space-y-2">
              <Textarea
                rows={3}
                autoFocus
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Nhập ghi chú nhanh khi đi buồng, y lệnh cần nhớ hôm nay..."
              />
              <div className="flex justify-end gap-2">
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    setNoteDraft(patient.pinnedRoundNote ?? '')
                    setEditingNote(false)
                  }}
                >
                  Hủy
                </Button>
                <Button size="xs" onClick={handleSaveNote}>
                  Lưu ghi chú
                </Button>
              </div>
            </div>
          ) : (
            <div
              onClick={() => setEditingNote(true)}
              className="mt-2 cursor-pointer rounded-xl bg-sky-50/50 px-3 py-2.5 text-sm leading-relaxed text-slate-800 hover:bg-sky-50 dark:bg-sky-950/25 dark:text-slate-100 dark:hover:bg-sky-950/40"
            >
              {patient.pinnedRoundNote?.trim() ? (
                patient.pinnedRoundNote
              ) : (
                <span className="italic text-slate-400">
                  Chạm vào đây để ghim ghi chú nhanh khi đi buồng...
                </span>
              )}
            </div>
          )}
        </section>

        {/* Active Issues & CTCAE Toxicity */}
        <section className="clinical-card rounded-2xl border-l-4 border-l-amber-500 p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
              <Activity className="h-3.5 w-3.5" />
              Vấn đề hiện tại & Độc tính (CTCAE)
            </div>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setShowAddIssue((s) => !s)}
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm
            </Button>
          </div>

          {showAddIssue && (
            <form
              onSubmit={handleAddIssue}
              className="mt-2.5 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/50"
            >
              <div className="flex flex-wrap gap-1">
                {ACTIVE_ISSUE_PRESETS.slice(0, 8).map((preset) => (
                  <button
                    key={preset.title}
                    type="button"
                    onClick={() => setIssueTitle(preset.title)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 hover:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
                  >
                    {preset.title}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Input
                  className="col-span-2 h-9 text-xs"
                  placeholder="Triệu chứng / Độc tính..."
                  value={issueTitle}
                  onChange={(e) => setIssueTitle(e.target.value)}
                />
                <Select
                  className="h-9 text-xs"
                  value={issueGrade}
                  onChange={(e) => setIssueGrade(e.target.value)}
                >
                  <option value="">Độ CTCAE</option>
                  <option value="1">Độ 1 (G1)</option>
                  <option value="2">Độ 2 (G2)</option>
                  <option value="3">Độ 3 (G3)</option>
                  <option value="4">Độ 4 (G4)</option>
                  <option value="5">Độ 5 (G5)</option>
                </Select>
              </div>
              <Input
                className="h-9 text-xs"
                placeholder="Xử trí / diễn tiến ngắn..."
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

          <div className="mt-2 space-y-1.5">
            {openIssues.length === 0 && !showAddIssue ? (
              <p className="text-xs italic text-slate-400 py-1">
                Không có triệu chứng / độc tính nổi bật đang hoạt động.
              </p>
            ) : (
              openIssues.map((iss) => (
                <div
                  key={iss.id}
                  className="flex items-start justify-between gap-2 rounded-xl bg-amber-50/60 px-2.5 py-2 text-xs dark:bg-amber-950/25"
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
                              : 'bg-amber-200 text-amber-900 dark:bg-amber-900/70 dark:text-amber-200',
                          )}
                        >
                          CTCAE G{iss.ctcaeGrade}
                        </span>
                      )}
                    </div>
                    {iss.note && (
                      <p className="mt-0.5 text-slate-600 dark:text-slate-300">{iss.note}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleIssueResolved(iss.id)}
                      title="Đánh dấu đã ổn định"
                      className="rounded p-1 text-emerald-600 hover:bg-emerald-100 dark:hover:bg-emerald-950 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteIssue(iss.id)}
                      title="Xóa"
                      className="rounded p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
            {resolvedIssues.length > 0 && (
              <div className="pt-1 text-[11px] text-slate-400">
                Đã ổn định:{' '}
                {resolvedIssues.map((i) => (
                  <button
                    key={i.id}
                    type="button"
                    onClick={() => handleToggleIssueResolved(i.id)}
                    className="mr-2 underline decoration-dotted hover:text-slate-600 cursor-pointer"
                  >
                    {i.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* 4 Clinical Tabs */}
      <Tabs.Root defaultValue="overview" className="space-y-3">
        <Tabs.List className="flex gap-1 overflow-x-auto no-scrollbar rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          <TabTrigger value="overview" label="Chẩn đoán & SHPT" />
          <TabTrigger
            value="timeline"
            label={`Điều trị (${patient.treatments.length})`}
          />
          <TabTrigger
            value="labs"
            label={`Cận lâm sàng${latestLabAlerts.length > 0 ? ' • !' : ''}`}
          />
          <TabTrigger
            value="plan"
            label={`Kế hoạch (${openPlansCount})`}
          />
        </Tabs.List>

        {/* TAB 1: DIAGNOSIS & BIOMARKERS */}
        <Tabs.Content value="overview" className="space-y-3">
          <div className="clinical-card rounded-2xl p-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-3">
                <InfoRow label="Chẩn đoán chính" value={patient.diagnosis.primarySite} strong />
                <InfoRow
                  label="Giải phẫu bệnh & Độ mô học"
                  value={[patient.diagnosis.pathology, patient.diagnosis.histologicGrade]
                    .filter(Boolean)
                    .join(' • ')}
                />
                <div className="grid grid-cols-2 gap-3">
                  <InfoRow
                    label={`Phân giai đoạn (${patient.diagnosis.tnmType || 'TNM'})`}
                    value={patient.diagnosis.tnm}
                    mono
                  />
                  <InfoRow
                    label="Giai đoạn chung"
                    value={patient.diagnosis.stage ? `Giai đoạn ${patient.diagnosis.stage}` : undefined}
                  />
                </div>
                <InfoRow label="Dòng điều trị" value={patient.diagnosis.lineOfTherapy} />
              </div>

              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <MetricMini
                    label="ECOG PS"
                    value={patient.diagnosis.ecog !== undefined ? `${patient.diagnosis.ecog}` : '—'}
                  />
                  <MetricMini
                    label="KPS"
                    value={patient.diagnosis.kps !== undefined ? `${patient.diagnosis.kps}%` : '—'}
                  />
                  <MetricMini
                    label="BSA"
                    value={bsa !== null ? `${bsa} m²` : '—'}
                    sub={
                      patient.weightKg || patient.heightCm
                        ? `${patient.weightKg ?? '?'}kg / ${patient.heightCm ?? '?'}cm`
                        : undefined
                    }
                  />
                </div>
                <InfoRow label="Bệnh nền quan trọng" value={patient.diagnosis.comorbidities} />
                <InfoRow
                  label="Tiền sử dị ứng"
                  value={patient.diagnosis.allergies || 'Chưa ghi nhận'}
                />
              </div>
            </div>

            {/* Molecular Biomarkers */}
            <div className="border-t border-slate-100 pt-3.5 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Dấu ấn sinh học / Sinh học phân tử (HMMD / NGS)
                </span>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => setShowAddBiomarker((s) => !s)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm dấu ấn
                </Button>
              </div>

              {showAddBiomarker && (
                <form
                  onSubmit={handleAddBiomarker}
                  className="mb-3 grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div>
                    <Input
                      list="biomarker-presets"
                      className="h-9 text-xs"
                      value={bmName}
                      onChange={(e) => setBmName(e.target.value)}
                      placeholder="Tên (EGFR, HER2...)"
                    />
                    <datalist id="biomarker-presets">
                      {BIOMARKER_PRESETS.map((p) => (
                        <option key={p} value={p} />
                      ))}
                    </datalist>
                  </div>
                  <Input
                    className="h-9 text-xs sm:col-span-2"
                    value={bmValue}
                    onChange={(e) => setBmValue(e.target.value)}
                    placeholder="Kết quả (VD: 3+, Exon 19 del, TPS 50%)"
                  />
                  <div className="flex gap-1.5">
                    <Select
                      className="h-9 text-xs"
                      value={bmHighlight}
                      onChange={(e) =>
                        setBmHighlight(e.target.value as BiomarkerItem['highlight'])
                      }
                    >
                      <option value="positive">Dương (+)</option>
                      <option value="negative">Âm (-)</option>
                      <option value="neutral">Khác</option>
                    </Select>
                    <Button type="submit" size="sm" className="h-9 shrink-0">
                      Thêm
                    </Button>
                  </div>
                </form>
              )}

              {patient.diagnosis.biomarkers.length === 0 ? (
                <p className="text-xs italic text-slate-400">
                  Chưa ghi nhận dấu ấn HMMD / Sinh học phân tử.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {patient.diagnosis.biomarkers.map((bm) => (
                    <span
                      key={bm.id}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium',
                        bm.highlight === 'positive'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : bm.highlight === 'negative'
                            ? 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
                            : 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800/60 dark:bg-indigo-950/50 dark:text-indigo-300',
                      )}
                    >
                      <strong className="font-semibold">{bm.name}:</strong> {bm.value}
                      <button
                        type="button"
                        onClick={() => handleDeleteBiomarker(bm.id)}
                        className="ml-0.5 opacity-60 hover:opacity-100 cursor-pointer"
                        aria-label={`Xóa ${bm.name}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Tabs.Content>

        {/* TAB 2: TREATMENT TIMELINE */}
        <Tabs.Content value="timeline" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Dòng thời gian điều trị đa mô thức
            </span>
            <div className="flex flex-wrap gap-1.5">
              <Button
                variant="outline"
                size="xs"
                onClick={() => setShowAddTreatment('surgery')}
              >
                <Scissors className="h-3.5 w-3.5 text-emerald-600" />
                + Phẫu thuật
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={() => setShowAddTreatment('systemic')}
              >
                <Syringe className="h-3.5 w-3.5 text-violet-600" />
                + Hóa chất / Toàn thân
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={() => setShowAddTreatment('radiotherapy')}
              >
                <Zap className="h-3.5 w-3.5 text-amber-500" />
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

          {patient.treatments.length === 0 ? (
            <div className="clinical-card rounded-2xl p-6 text-center text-xs text-slate-500">
              Chưa có mốc điều trị nào. Chọn <strong>+ Phẫu thuật</strong>,{' '}
              <strong>+ Hóa chất</strong> hoặc <strong>+ Xạ trị</strong> ở trên để thêm.
            </div>
          ) : (
            <div className="relative space-y-3 pl-5 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
              {patient.treatments.map((tr) => (
                <div key={tr.id} className="relative clinical-card rounded-2xl p-4">
                  <span
                    className={cn(
                      'absolute -left-[22px] top-5 h-3 w-3 rounded-full ring-4 ring-slate-50 dark:ring-slate-950',
                      tr.modality === 'surgery'
                        ? 'bg-emerald-500'
                        : tr.modality === 'systemic'
                          ? 'bg-violet-500'
                          : 'bg-amber-500',
                    )}
                  />

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            'rounded-md px-2 py-0.5 text-[11px] font-semibold',
                            tr.modality === 'surgery'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : tr.modality === 'systemic'
                                ? 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300'
                                : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
                          )}
                        >
                          {tr.modality === 'surgery'
                            ? 'Phẫu thuật'
                            : tr.modality === 'systemic'
                              ? 'Hóa chất / Toàn thân'
                              : `Xạ trị${tr.technique ? ` • ${tr.technique}` : ''}`}
                        </span>
                        {tr.modality === 'surgery' && tr.margin && (
                          <span className="font-mono-num rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold dark:bg-slate-800">
                            Diện cắt {tr.margin}
                          </span>
                        )}
                        {tr.modality === 'systemic' && tr.response && (
                          <span
                            className={cn(
                              'rounded px-1.5 py-0.5 text-[11px] font-semibold',
                              tr.response === 'CR' || tr.response === 'PR'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : tr.response === 'PD'
                                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
                            )}
                          >
                            {RESPONSE_LABELS[tr.response]}
                          </span>
                        )}
                      </div>

                      <h4 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                        {tr.modality === 'surgery'
                          ? tr.procedure
                          : tr.modality === 'systemic'
                            ? tr.regimen
                            : tr.targetRegion}
                      </h4>

                      {/* Modality-specific details */}
                      {tr.modality === 'surgery' && (
                        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          {tr.date && <span>Ngày mổ: {formatShortDate(tr.date)}</span>}
                          {tr.lymphNodes && <span>Hạch: {tr.lymphNodes}</span>}
                        </div>
                      )}

                      {tr.modality === 'systemic' && (
                        <div className="mt-2 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-200">
                              Chu kỳ: {tr.cyclesCompleted ?? 0}
                              {tr.cyclesPlanned ? ` / ${tr.cyclesPlanned}` : ''}
                            </span>
                            <div className="flex items-center gap-1">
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
                                +1 chu kỳ
                              </Button>
                            </div>
                          </div>
                          {tr.cyclesPlanned && tr.cyclesPlanned > 0 && (
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className="h-full rounded-full bg-violet-600 dark:bg-violet-400 transition-all"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.round(((tr.cyclesCompleted ?? 0) / tr.cyclesPlanned) * 100),
                                  )}%`,
                                }}
                              />
                            </div>
                          )}
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                            {tr.lastCycleDate && (
                              <span>Truyền gần nhất: {formatShortDate(tr.lastCycleDate)}</span>
                            )}
                            {tr.nextCycleDate && (
                              <span className="font-medium text-sky-700 dark:text-sky-400">
                                Hẹn CK tiếp: {formatShortDate(tr.nextCycleDate)}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {tr.modality === 'radiotherapy' && (
                        <div className="mt-2 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-200">
                              {tr.totalDoseGy ? `${tr.totalDoseGy} Gy` : ''}
                              {tr.dosePerFractionGy ? ` (${tr.dosePerFractionGy} Gy/fx)` : ''}
                              {tr.fractionsPlanned
                                ? ` • Đã xạ ${tr.fractionsCompleted ?? 0}/${tr.fractionsPlanned} buổi`
                                : ''}
                            </span>
                            <div className="flex items-center gap-1">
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
                            </div>
                          </div>
                          {tr.fractionsPlanned && tr.fractionsPlanned > 0 && (
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className="h-full rounded-full bg-amber-500 transition-all"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.round(
                                      ((tr.fractionsCompleted ?? 0) / tr.fractionsPlanned) * 100,
                                    ),
                                  )}%`,
                                }}
                              />
                            </div>
                          )}
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                            {tr.startDate && <span>Bắt đầu: {formatShortDate(tr.startDate)}</span>}
                            {tr.expectedEndDate && (
                              <span>Dự kiến xong: {formatShortDate(tr.expectedEndDate)}</span>
                            )}
                          </div>
                        </div>
                      )}

                      {tr.notes && (
                        <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                          {tr.notes}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteTreatment(tr.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800 cursor-pointer"
                      aria-label="Xóa mốc điều trị"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Tabs.Content>

        {/* TAB 3: PARACLINICAL (MARKERS + LABS + IMAGING) */}
        <Tabs.Content value="labs" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Cận lâm sàng cốt lõi
            </span>
            <Button variant="primary" size="xs" onClick={onOpenImport}>
              <FileUp className="h-3.5 w-3.5" />
              Đọc tự động từ PDF / Ảnh / Text
            </Button>
          </div>

          {/* 3A. Tumor Markers with Sparklines */}
          <div className="clinical-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <FlaskConical className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                Chất chỉ điểm khối u (Tumor Markers)
              </div>
              <Button variant="outline" size="xs" onClick={() => setShowAddMarker((s) => !s)}>
                <Plus className="h-3.5 w-3.5" />
                Thêm Marker
              </Button>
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

            {markerGroups.length === 0 ? (
              <p className="text-xs italic text-slate-400">Chưa có kết quả Tumor Marker.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {markerGroups.map(([name, entries]) => {
                  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date))
                  const latest = sorted[sorted.length - 1]
                  return (
                    <div
                      key={name}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40"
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
                      <div className="mt-2 flex flex-wrap gap-1 border-t border-slate-200/70 pt-2 dark:border-slate-700/70">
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
          </div>

          {/* 3B. Core Hematology & Biochemistry */}
          <div className="clinical-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Huyết học & Sinh hóa cốt lõi
              </div>
              <Button variant="outline" size="xs" onClick={() => setShowAddLab((s) => !s)}>
                <Plus className="h-3.5 w-3.5" />
                Thêm phiếu XN
              </Button>
            </div>

            {showAddLab && (
              <InlineLabForm
                onCancel={() => setShowAddLab(false)}
                onSave={(panel) => {
                  patchPatient({ labs: [panel, ...patient.labs] })
                  setShowAddLab(false)
                }}
              />
            )}

            {sortedLabs.length === 0 ? (
              <p className="text-xs italic text-slate-400">Chưa ghi nhận xét nghiệm máu.</p>
            ) : (
              <div className="overflow-x-auto -mx-4 px-4">
                <table className="w-full min-w-[620px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                      <th className="py-2 pr-2 font-medium">Ngày</th>
                      <th className="py-2 px-2 font-medium">WBC</th>
                      <th className="py-2 px-2 font-medium">ANC</th>
                      <th className="py-2 px-2 font-medium">Hb</th>
                      <th className="py-2 px-2 font-medium">PLT</th>
                      <th className="py-2 px-2 font-medium">Cr / eGFR</th>
                      <th className="py-2 px-2 font-medium">AST / ALT</th>
                      <th className="py-2 px-2 font-medium">Bili TP</th>
                      <th className="py-2 pl-2"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {sortedLabs.map((l) => {
                      const anc =
                        l.anc ??
                        (l.wbc !== undefined && l.neutrophilPct !== undefined
                          ? Math.round(((l.wbc * l.neutrophilPct) / 100) * 100) / 100
                          : undefined)
                      return (
                        <tr key={l.id} className="font-mono-num">
                          <td className="py-2.5 pr-2 font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {formatShortDate(l.date)}
                          </td>
                          <LabCell value={l.wbc} severity={getLabCellSeverity('wbc', l.wbc)} />
                          <LabCell value={anc} severity={getLabCellSeverity('anc', anc)} />
                          <LabCell value={l.hb} severity={getLabCellSeverity('hb', l.hb)} />
                          <LabCell value={l.plt} severity={getLabCellSeverity('plt', l.plt)} />
                          <td className="py-2.5 px-2 whitespace-nowrap">
                            <span className={severityTextClass(getLabCellSeverity('creatinine', l.creatinine))}>
                              {l.creatinine ?? '—'}
                            </span>
                            {l.egfr !== undefined && (
                              <span className="text-slate-400"> / {l.egfr}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-2 whitespace-nowrap">
                            <span className={severityTextClass(getLabCellSeverity('ast', l.ast))}>
                              {l.ast ?? '—'}
                            </span>
                            <span className="text-slate-400"> / </span>
                            <span className={severityTextClass(getLabCellSeverity('alt', l.alt))}>
                              {l.alt ?? '—'}
                            </span>
                          </td>
                          <LabCell
                            value={l.bilirubinTotal}
                            severity={getLabCellSeverity('bilirubinTotal', l.bilirubinTotal)}
                          />
                          <td className="py-2.5 pl-2 text-right">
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
          </div>

          {/* 3C. Imaging Summaries */}
          <div className="clinical-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <ImageIcon className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                Chẩn đoán hình ảnh (CT / MRI / PET-CT)
              </div>
              <Button variant="outline" size="xs" onClick={() => setShowAddImaging((s) => !s)}>
                <Plus className="h-3.5 w-3.5" />
                Thêm CĐHA
              </Button>
            </div>

            {showAddImaging && (
              <InlineImagingForm
                onCancel={() => setShowAddImaging(false)}
                onSave={(img) => {
                  patchPatient({ imaging: [img, ...patient.imaging] })
                  setShowAddImaging(false)
                }}
              />
            )}

            {sortedImaging.length === 0 ? (
              <p className="text-xs italic text-slate-400">Chưa có tóm tắt chẩn đoán hình ảnh.</p>
            ) : (
              <div className="space-y-2.5">
                {sortedImaging.map((img) => (
                  <div
                    key={img.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="rounded bg-sky-100 px-2 py-0.5 font-semibold text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                          {img.modality}
                        </span>
                        {img.region && (
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            {img.region}
                          </span>
                        )}
                        <span className="font-mono-num text-slate-400">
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
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                      {img.summary}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Tabs.Content>

        {/* TAB 4: NEXT PLAN CHECKLIST */}
        <Tabs.Content value="plan" className="space-y-3">
          <div className="clinical-card rounded-2xl p-4 space-y-3">
            <form onSubmit={handleAddPlan} className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {PLAN_PRESETS.map((preset) => (
                  <button
                    key={preset.title}
                    type="button"
                    onClick={() => handleAddPlan(undefined, preset.title)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-sky-400 hover:text-sky-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300 cursor-pointer"
                  >
                    + {preset.title}
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  placeholder="Nhập việc cần làm tiếp theo..."
                  value={newPlanTitle}
                  onChange={(e) => setNewPlanTitle(e.target.value)}
                  className="flex-1"
                />
                <div className="flex gap-2">
                  <Input
                    type="date"
                    value={newPlanDate}
                    onChange={(e) => setNewPlanDate(e.target.value)}
                    className="w-40 font-mono-num text-xs"
                  />
                  <Button type="submit" className="shrink-0">
                    <Plus className="h-4 w-4" />
                    Thêm
                  </Button>
                </div>
              </div>
            </form>

            {patient.planItems.length === 0 ? (
              <p className="py-4 text-center text-xs italic text-slate-400">
                Chưa có công việc nào trong kế hoạch.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {[...patient.planItems]
                  .sort((a, b) => {
                    if (a.done !== b.done) return a.done ? 1 : -1
                    return (a.dueDate || '9999').localeCompare(b.dueDate || '9999')
                  })
                  .map((item) => {
                    const dueState = compareDueDate(item.dueDate)
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => handleTogglePlan(item.id)}
                          className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                        >
                          {item.done ? (
                            <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-500" />
                          ) : (
                            <Circle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-slate-300 dark:text-slate-600" />
                          )}
                          <span
                            className={cn(
                              'text-sm leading-snug',
                              item.done
                                ? 'line-through text-slate-400'
                                : 'text-slate-800 dark:text-slate-100',
                            )}
                          >
                            {item.title}
                          </span>
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          {item.dueDate && (
                            <span
                              className={cn(
                                'font-mono-num inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium',
                                item.done
                                  ? 'bg-slate-100 text-slate-400 dark:bg-slate-800'
                                  : dueState === 'overdue'
                                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                    : dueState === 'today'
                                      ? 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300'
                                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
                              )}
                            >
                              <Calendar className="h-3 w-3" />
                              {dueState === 'today' && !item.done
                                ? 'Hôm nay'
                                : formatShortDate(item.dueDate)}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeletePlan(item.id)}
                            className="rounded p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            aria-label="Xóa việc"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
              </div>
            )}
          </div>
        </Tabs.Content>
      </Tabs.Root>

      {/* Danger Zone: Delete Patient */}
      <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white/60 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/40">
        <span className="text-slate-400">
          Cập nhật lần cuối: {formatShortDate(patient.updatedAt)}
        </span>
        {confirmDelete ? (
          <div className="flex items-center gap-2">
            <span className="font-medium text-rose-600 dark:text-rose-400">
              Xác nhận xóa hồ sơ này?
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
  )
}

/* ---------- Helper Subcomponents ---------- */

function TabTrigger({ value, label }: { value: string; label: string }) {
  return (
    <Tabs.Trigger
      value={value}
      className="flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium text-slate-600 transition-all hover:text-slate-900 data-[state=active]:bg-sky-600 data-[state=active]:text-white dark:text-slate-300 dark:hover:text-white dark:data-[state=active]:bg-sky-500 dark:data-[state=active]:text-slate-950 cursor-pointer"
    >
      {label}
    </Tabs.Trigger>
  )
}

function InfoRow({
  label,
  value,
  strong,
  mono,
}: {
  label: string
  value?: string
  strong?: boolean
  mono?: boolean
}) {
  return (
    <div>
      <div className="text-[11px] font-medium text-slate-400">{label}</div>
      <div
        className={cn(
          'mt-0.5 text-sm text-slate-800 dark:text-slate-100',
          strong && 'font-semibold',
          mono && 'font-mono-num font-semibold',
        )}
      >
        {value?.trim() || <span className="italic text-slate-400 text-xs">Chưa có</span>}
      </div>
    </div>
  )
}

function MetricMini({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 text-center dark:border-slate-800 dark:bg-slate-800/40">
      <div className="text-[10px] font-medium text-slate-400 uppercase">{label}</div>
      <div className="font-mono-num mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
        {value}
      </div>
      {sub && <div className="text-[10px] text-slate-400 truncate">{sub}</div>}
    </div>
  )
}

function severityTextClass(severity: 'normal' | 'warning' | 'danger'): string {
  if (severity === 'danger') return 'font-bold text-rose-600 dark:text-rose-400'
  if (severity === 'warning') return 'font-semibold text-amber-600 dark:text-amber-400'
  return 'text-slate-700 dark:text-slate-200'
}

function LabCell({
  value,
  severity,
}: {
  value?: number
  severity: 'normal' | 'warning' | 'danger'
}) {
  return (
    <td className={cn('py-2.5 px-2 whitespace-nowrap', severityTextClass(severity))}>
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
    if (modality === 'surgery') {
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
      className="clinical-card rounded-2xl border-sky-200 p-4 space-y-3 dark:border-sky-900/70"
    >
      <div className="text-xs font-semibold text-sky-700 dark:text-sky-400">
        {modality === 'surgery'
          ? 'Thêm mốc Phẫu thuật'
          : modality === 'systemic'
            ? 'Thêm phác đồ Hóa chất / Toàn thân'
            : 'Thêm kế hoạch Xạ trị'}
      </div>

      {modality === 'surgery' && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <FieldLabel>Phương pháp phẫu thuật *</FieldLabel>
            <Input
              required
              value={procedure}
              onChange={(e) => setProcedure(e.target.value)}
              placeholder="VD: Cắt thùy phổi phải + vét hạch trung thất"
            />
          </div>
          <div>
            <FieldLabel>Ngày mổ</FieldLabel>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <FieldLabel>Diện cắt</FieldLabel>
            <Select value={margin} onChange={(e) => setMargin(e.target.value as MarginStatus)}>
              <option value="R0">R0 (Âm tính)</option>
              <option value="R1">R1 (Vi thể)</option>
              <option value="R2">R2 (Đại thể)</option>
              <option value="Rx">Rx (Chưa rõ)</option>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <FieldLabel>Tình trạng hạch</FieldLabel>
            <Input
              value={lymphNodes}
              onChange={(e) => setLymphNodes(e.target.value)}
              placeholder="VD: 2/18 hạch dương tính"
            />
          </div>
        </div>
      )}

      {modality === 'systemic' && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="col-span-2 sm:col-span-4">
            <FieldLabel>Phác đồ hóa chất / đích / miễn dịch *</FieldLabel>
            <Input
              required
              value={regimen}
              onChange={(e) => setRegimen(e.target.value)}
              placeholder="VD: mFOLFOX6, Paclitaxel + Carboplatin, Pembrolizumab..."
            />
          </div>
          <div>
            <FieldLabel>Đã truyền (CK)</FieldLabel>
            <Input
              type="number"
              min="0"
              value={cyclesCompleted}
              onChange={(e) => setCyclesCompleted(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>Tổng dự kiến</FieldLabel>
            <Input
              type="number"
              min="1"
              value={cyclesPlanned}
              onChange={(e) => setCyclesPlanned(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>Truyền gần nhất</FieldLabel>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <FieldLabel>Hẹn CK kế tiếp</FieldLabel>
            <Input
              type="date"
              value={nextCycleDate}
              onChange={(e) => setNextCycleDate(e.target.value)}
            />
          </div>
          <div className="col-span-2">
            <FieldLabel>Đánh giá đáp ứng (RECIST)</FieldLabel>
            <Select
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
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div>
            <FieldLabel>Kỹ thuật</FieldLabel>
            <Select value={technique} onChange={(e) => setTechnique(e.target.value)}>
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
              value={targetRegion}
              onChange={(e) => setTargetRegion(e.target.value)}
              placeholder="VD: U trực tràng + hạch chậu, Thành ngực phải..."
            />
          </div>
          <div>
            <FieldLabel>Tổng liều (Gy)</FieldLabel>
            <Input
              type="number"
              step="0.1"
              value={totalDoseGy}
              onChange={(e) => setTotalDoseGy(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>Phân liều (Gy/fx)</FieldLabel>
            <Input
              type="number"
              step="0.1"
              value={dosePerFractionGy}
              onChange={(e) => setDosePerFractionGy(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>Đã xạ (buổi)</FieldLabel>
            <Input
              type="number"
              min="0"
              value={fractionsCompleted}
              onChange={(e) => setFractionsCompleted(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>Tổng số buổi</FieldLabel>
            <Input
              type="number"
              min="1"
              value={fractionsPlanned}
              onChange={(e) => setFractionsPlanned(e.target.value)}
            />
          </div>
          <div className="col-span-1 sm:col-span-2">
            <FieldLabel>Ngày bắt đầu</FieldLabel>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="col-span-1 sm:col-span-2">
            <FieldLabel>Dự kiến kết thúc</FieldLabel>
            <Input
              type="date"
              value={expectedEndDate}
              onChange={(e) => setExpectedEndDate(e.target.value)}
            />
          </div>
        </div>
      )}

      <div>
        <FieldLabel>Ghi chú thêm</FieldLabel>
        <Input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Dung nạp, thuốc dự phòng, lý do giảm liều..."
        />
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Hủy
        </Button>
        <Button type="submit" size="sm">
          Lưu vào Timeline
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
      className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-5 dark:border-slate-800 dark:bg-slate-800/40"
    >
      <div>
        <FieldLabel>Marker</FieldLabel>
        <Input
          list="marker-presets"
          className="h-9 text-xs"
          value={name}
          onChange={(e) => handleSelectPreset(e.target.value)}
        />
        <datalist id="marker-presets">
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
          className="h-9 text-xs"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </div>
      <div>
        <FieldLabel>Đơn vị</FieldLabel>
        <Input className="h-9 text-xs" value={unit} onChange={(e) => setUnit(e.target.value)} />
      </div>
      <div>
        <FieldLabel>Ngày XN</FieldLabel>
        <Input
          type="date"
          className="h-9 text-xs"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      <div className="col-span-2 flex items-end justify-end gap-1.5 sm:col-span-1">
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
      className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/40"
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <div>
          <FieldLabel>Ngày XN</FieldLabel>
          <Input type="date" className="h-9 text-xs" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <FieldLabel>WBC (G/L)</FieldLabel>
          <Input type="number" step="any" className="h-9 text-xs" value={wbc} onChange={(e) => setWbc(e.target.value)} />
        </div>
        <div>
          <FieldLabel>ANC (G/L)</FieldLabel>
          <Input type="number" step="any" className="h-9 text-xs" value={anc} onChange={(e) => setAnc(e.target.value)} />
        </div>
        <div>
          <FieldLabel>Hb (g/L)</FieldLabel>
          <Input type="number" step="any" className="h-9 text-xs" value={hb} onChange={(e) => setHb(e.target.value)} />
        </div>
        <div>
          <FieldLabel>PLT (G/L)</FieldLabel>
          <Input type="number" step="any" className="h-9 text-xs" value={plt} onChange={(e) => setPlt(e.target.value)} />
        </div>
        <div>
          <FieldLabel>Creatinine</FieldLabel>
          <Input type="number" step="any" className="h-9 text-xs" value={creatinine} onChange={(e) => setCreatinine(e.target.value)} />
        </div>
        <div>
          <FieldLabel>eGFR</FieldLabel>
          <Input type="number" step="any" className="h-9 text-xs" value={egfr} onChange={(e) => setEgfr(e.target.value)} />
        </div>
        <div>
          <FieldLabel>AST (U/L)</FieldLabel>
          <Input type="number" step="any" className="h-9 text-xs" value={ast} onChange={(e) => setAst(e.target.value)} />
        </div>
        <div>
          <FieldLabel>ALT (U/L)</FieldLabel>
          <Input type="number" step="any" className="h-9 text-xs" value={alt} onChange={(e) => setAlt(e.target.value)} />
        </div>
        <div>
          <FieldLabel>Bili TP</FieldLabel>
          <Input type="number" step="any" className="h-9 text-xs" value={bili} onChange={(e) => setBili(e.target.value)} />
        </div>
      </div>
      <div className="flex justify-end gap-1.5">
        <Button variant="ghost" size="xs" onClick={onCancel}>
          Hủy
        </Button>
        <Button type="submit" size="xs">
          Lưu xét nghiệm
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
      className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/40"
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div>
          <FieldLabel>Kỹ thuật</FieldLabel>
          <Select
            className="h-9 text-xs"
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
            className="h-9 text-xs"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            placeholder="VD: Ngực - Bụng, Sọ não..."
          />
        </div>
        <div>
          <FieldLabel>Ngày chụp</FieldLabel>
          <Input
            type="date"
            className="h-9 text-xs"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      </div>
      <div>
        <FieldLabel>Tóm tắt kết quả chính *</FieldLabel>
        <Textarea
          required
          rows={2}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="VD: U phổi phải giảm kích thước 48mm -> 32mm (PR), không có di căn mới..."
        />
      </div>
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
