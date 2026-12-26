import * as React from 'react'
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  Check,
  ClipboardCopy,
  Flag,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import {
  ACTIVE_ISSUE_PRESETS,
  PATIENT_STATUS_LIST,
  PATIENT_STATUS_MAP,
  type ActiveIssue,
  type Patient,
  type PatientStatus,
  type PlanItem,
} from '@/types/patient'
import { evaluateLabAlerts } from '@/lib/clinicalCalculators'
import {
  compareDueDate,
  formatShortDate,
  generateHandoverSummary,
  getPatientAge,
  getTodayIso,
} from '@/lib/handoverSummary'
import { createId } from '@/lib/storage'
import { Badge, Button } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'

export type FilterKey = 'all' | 'priority' | 'due_today' | PatientStatus
type SortKey = 'priority' | 'name' | 'status' | 'updated'

function stripVietnamese(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
}

function isPlanDueTodayOrOverdue(item: PlanItem): boolean {
  const state = compareDueDate(item.dueDate)
  return state === 'today' || state === 'overdue'
}

function hasDueTodayOrOverdue(patient: Patient): boolean {
  return patient.planItems.some((item) => !item.done && isPlanDueTodayOrOverdue(item))
}

function getLatestTreatmentText(patient: Patient): { primary: string; progress?: string } | null {
  if (patient.treatments.length === 0) {
    return patient.treatmentFreeNote?.trim()
      ? { primary: patient.treatmentFreeNote.trim() }
      : null
  }
  const active =
    [...patient.treatments]
      .reverse()
      .find(
        (t) =>
          (t.modality === 'systemic' &&
            t.cyclesPlanned &&
            (t.cyclesCompleted ?? 0) < t.cyclesPlanned) ||
          (t.modality === 'radiotherapy' &&
            t.fractionsPlanned &&
            (t.fractionsCompleted ?? 0) < t.fractionsPlanned),
      ) ?? patient.treatments[patient.treatments.length - 1]

  if (active.modality === 'systemic') {
    const progress = active.cyclesPlanned
      ? `CK ${active.cyclesCompleted ?? 0}/${active.cyclesPlanned}${active.response && active.response !== 'NE' ? ` • ${active.response}` : ''}`
      : `${active.cyclesCompleted ?? 0} CK`
    return { primary: active.regimen, progress }
  }
  if (active.modality === 'radiotherapy') {
    const progress = active.fractionsPlanned
      ? `${active.fractionsCompleted ?? 0}/${active.fractionsPlanned} fx${active.totalDoseGy ? ` • ${active.totalDoseGy}Gy` : ''}`
      : active.totalDoseGy
        ? `${active.totalDoseGy} Gy`
        : undefined
    return {
      primary: `${active.technique ? `${active.technique}: ` : ''}${active.targetRegion}`,
      progress,
    }
  }
  if (active.modality === 'medical') {
    return {
      primary: `Nội khoa: ${active.title}`,
      progress: active.date ? formatShortDate(active.date) : undefined,
    }
  }
  return {
    primary: `PT: ${active.procedure}`,
    progress: [active.margin, active.date ? formatShortDate(active.date) : null]
      .filter(Boolean)
      .join(' • '),
  }
}

export function PatientDatabaseTable({
  patients,
  filter,
  onFilterChange,
  searchQuery,
  onSearchChange,
  onSelectPatient,
  onUpdatePatient,
  onDeletePatient,
  onTogglePriority,
  onCreateNew,
  onClearDemoData,
  onNotifyUndo,
}: {
  patients: Patient[]
  filter: FilterKey
  onFilterChange: (f: FilterKey) => void
  searchQuery: string
  onSearchChange: (q: string) => void
  onSelectPatient: (id: string) => void
  onUpdatePatient: (updated: Patient) => void
  onDeletePatient: (id: string) => void
  onTogglePriority: (id: string) => void
  onCreateNew: () => void
  onClearDemoData: () => void
  onNotifyUndo: (message: string, undoAction: () => void) => void
}) {
  const [sortBy, setSortBy] = React.useState<SortKey>('priority')
  const [copiedId, setCopiedId] = React.useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null)
  const [addingCell, setAddingCell] = React.useState<{
    patientId: string
    field: 'issue' | 'note' | 'plan'
  } | null>(null)
  const [draftText, setDraftText] = React.useState('')
  const [draftGrade, setDraftGrade] = React.useState('')
  const [draftDate, setDraftDate] = React.useState(getTodayIso())

  const demoCount = React.useMemo(
    () => patients.filter((p) => p.id.startsWith('pt_demo_')).length,
    [patients],
  )
  const priorityCount = React.useMemo(
    () => patients.filter((p) => p.priority !== 'normal').length,
    [patients],
  )
  const dueTodayCount = React.useMemo(
    () => patients.filter(hasDueTodayOrOverdue).length,
    [patients],
  )

  const statusCounts = React.useMemo(() => {
    const map: Record<string, number> = {}
    for (const p of patients) map[p.status] = (map[p.status] ?? 0) + 1
    return map
  }, [patients])

  const filteredPatients = React.useMemo(() => {
    const q = stripVietnamese(searchQuery.trim())
    const prioRank = { urgent: 0, starred: 1, normal: 2 }

    return patients
      .filter((p) => {
        if (filter === 'priority' && p.priority === 'normal') return false
        if (filter === 'due_today' && !hasDueTodayOrOverdue(p)) return false
        if (
          filter !== 'all' &&
          filter !== 'priority' &&
          filter !== 'due_today' &&
          p.status !== filter
        ) {
          return false
        }
        if (!q) return true
        const haystack = stripVietnamese(
          [
            p.fullName,
            p.patientCode,
            p.location,
            p.diagnosis.primarySite,
            p.diagnosis.pathology,
            p.diagnosis.tnm,
            p.diagnosis.stage,
            p.diagnosis.biomarkers.map((b) => `${b.name} ${b.value}`).join(' '),
            p.treatments
              .map((t) =>
                t.modality === 'systemic'
                  ? t.regimen
                  : t.modality === 'radiotherapy'
                    ? `${t.technique ?? ''} ${t.targetRegion}`
                    : t.modality === 'medical'
                      ? `${t.title} ${t.details ?? ''}`
                      : t.procedure,
              )
              .join(' '),
            p.treatmentFreeNote,
            p.otherLabsNote,
            p.pinnedRoundNote,
            p.activeIssues.map((i) => i.title).join(' '),
            p.activeIssuesFreeNote,
            p.planItems.map((pl) => pl.title).join(' '),
          ]
            .filter(Boolean)
            .join(' '),
        )
        return haystack.includes(q)
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.fullName.localeCompare(b.fullName, 'vi')
        if (sortBy === 'status') return a.status.localeCompare(b.status)
        if (sortBy === 'updated') return b.updatedAt.localeCompare(a.updatedAt)
        if (prioRank[a.priority] !== prioRank[b.priority]) {
          return prioRank[a.priority] - prioRank[b.priority]
        }
        const aDue = hasDueTodayOrOverdue(a) ? 0 : 1
        const bDue = hasDueTodayOrOverdue(b) ? 0 : 1
        if (aDue !== bDue) return aDue - bDue
        return b.updatedAt.localeCompare(a.updatedAt)
      })
  }, [patients, filter, searchQuery, sortBy])

  const openInlineAdd = (patientId: string, field: 'issue' | 'note' | 'plan') => {
    setAddingCell({ patientId, field })
    setDraftText('')
    setDraftGrade('')
    setDraftDate(getTodayIso())
  }

  const closeInlineAdd = () => {
    setAddingCell(null)
    setDraftText('')
    setDraftGrade('')
  }

  const submitInlineAdd = (patient: Patient, field: 'issue' | 'note' | 'plan') => {
    const val = draftText.trim()
    if (!val) return
    const now = new Date().toISOString()

    if (field === 'issue') {
      const nextIssue: ActiveIssue = {
        id: createId('iss'),
        title: val,
        ctcaeGrade: draftGrade ? (Number(draftGrade) as 1 | 2 | 3 | 4 | 5) : undefined,
        category: 'toxicity',
        resolved: false,
        updatedAt: now,
      }
      onUpdatePatient({
        ...patient,
        activeIssues: [nextIssue, ...patient.activeIssues],
        updatedAt: now,
      })
    } else if (field === 'note') {
      const existing = patient.pinnedRoundNote?.trim()
      const merged = existing ? `${existing}\n• ${val}` : val
      onUpdatePatient({
        ...patient,
        pinnedRoundNote: merged,
        pinnedRoundNoteUpdatedAt: now,
        updatedAt: now,
      })
    } else {
      const nextPlan: PlanItem = {
        id: createId('pl'),
        title: val,
        dueDate: draftDate || getTodayIso(),
        done: false,
      }
      onUpdatePatient({
        ...patient,
        planItems: [nextPlan, ...patient.planItems],
        updatedAt: now,
      })
    }
    closeInlineAdd()
  }

  const handleResetField = (patient: Patient, field: 'issue' | 'note' | 'plan') => {
    const snapshot = patient
    const now = new Date().toISOString()

    if (field === 'issue') {
      if (
        patient.activeIssues.filter((i) => !i.resolved).length === 0 &&
        !patient.activeIssuesFreeNote?.trim()
      ) {
        return
      }
      onUpdatePatient({
        ...patient,
        activeIssues: [],
        activeIssuesFreeNote: '',
        updatedAt: now,
      })
      onNotifyUndo(`Đã làm mới vấn đề hiện tại của ${patient.fullName}`, () =>
        onUpdatePatient(snapshot),
      )
    } else if (field === 'note') {
      if (!patient.pinnedRoundNote?.trim()) return
      onUpdatePatient({
        ...patient,
        pinnedRoundNote: '',
        pinnedRoundNoteUpdatedAt: now,
        updatedAt: now,
      })
      onNotifyUndo(`Đã làm mới ghi chú nhanh của ${patient.fullName}`, () =>
        onUpdatePatient(snapshot),
      )
    } else {
      if (patient.planItems.length === 0) return
      // Smart Reset: clear today/overdue & completed tasks first while preserving future scheduled plans
      const remainingFuture = patient.planItems.filter(
        (item) => !item.done && !isPlanDueTodayOrOverdue(item),
      )
      if (remainingFuture.length > 0 && remainingFuture.length < patient.planItems.length) {
        onUpdatePatient({ ...patient, planItems: remainingFuture, updatedAt: now })
        onNotifyUndo(
          `Đã dọn việc hôm nay / đã xong của ${patient.fullName} (giữ lại ${remainingFuture.length} lịch hẹn sắp tới)`,
          () => onUpdatePatient(snapshot),
        )
      } else {
        onUpdatePatient({ ...patient, planItems: [], updatedAt: now })
        onNotifyUndo(`Đã làm mới toàn bộ kế hoạch của ${patient.fullName}`, () =>
          onUpdatePatient(snapshot),
        )
      }
    }
  }

  const handleTogglePlanItem = (patient: Patient, planId: string) => {
    onUpdatePatient({
      ...patient,
      planItems: patient.planItems.map((p) => (p.id === planId ? { ...p, done: !p.done } : p)),
      updatedAt: new Date().toISOString(),
    })
  }

  const handleQuickCopy = (patient: Patient) => {
    const summary = generateHandoverSummary(patient, 'brief')
    navigator.clipboard?.writeText(summary).catch(() => {})
    setCopiedId(patient.id)
    setTimeout(() => setCopiedId((curr) => (curr === patient.id ? null : curr)), 1600)
  }

  const cellBorder = 'border-r border-slate-300 dark:border-slate-600/90 last:border-r-0'
  const headerCellBorder = 'border-r border-slate-300 dark:border-slate-600 last:border-r-0'

  return (
    <div className="space-y-3">
      {/* Compact 1-Line Demo Data Dismiss Strip */}
      {demoCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-1.5 text-xs text-sky-900 dark:border-sky-900/70 dark:bg-sky-950/35 dark:text-sky-200">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
            Đang có <strong>{demoCount} hồ sơ mẫu</strong> để xem thử giao diện.
          </span>
          <button
            type="button"
            onClick={onClearDemoData}
            className="rounded-md border border-sky-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 dark:border-sky-700 dark:bg-slate-900 dark:text-sky-300 dark:hover:bg-sky-950 cursor-pointer"
          >
            Xóa nhanh dữ liệu mẫu
          </button>
        </div>
      )}

      {/* Compact Database Toolbar (Single Primary + Thêm BN CTA) */}
      <div className="clinical-card rounded-xl border-slate-300 dark:border-slate-700 p-3 space-y-2.5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Lọc nhanh bảng bệnh nhân theo tên, mã BN, chẩn đoán, TNM, phác đồ, phòng..."
              className="h-9.5 w-full rounded-lg border border-slate-300 bg-slate-50/70 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-500 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:bg-slate-900"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 h-9.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
              <ArrowUpDown className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <select
                aria-label="Sắp xếp danh sách"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="bg-transparent font-medium focus:outline-none cursor-pointer dark:bg-slate-900"
              >
                <option value="priority">Ưu tiên & Hôm nay</option>
                <option value="updated">Mới cập nhật</option>
                <option value="name">Tên A → Z</option>
                <option value="status">Trạng thái</option>
              </select>
            </div>
            <Button size="sm" className="h-9.5" onClick={onCreateNew}>
              <Plus className="h-4 w-4" />
              Thêm BN
            </Button>
          </div>
        </div>

        {/* Single-row Filter Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
          <FilterPill
            active={filter === 'all'}
            onClick={() => onFilterChange('all')}
            label="Tất cả"
            count={patients.length}
          />
          <FilterPill
            active={filter === 'priority'}
            onClick={() => onFilterChange('priority')}
            label="⭐ Ưu tiên"
            count={priorityCount}
          />
          <FilterPill
            active={filter === 'due_today'}
            onClick={() => onFilterChange('due_today')}
            label="📌 Việc hôm nay"
            count={dueTodayCount}
          />
          <span className="mx-0.5 h-4 w-px bg-slate-300 dark:bg-slate-700 shrink-0" />
          {PATIENT_STATUS_LIST.map((st) => (
            <FilterPill
              key={st.value}
              active={filter === st.value}
              onClick={() => onFilterChange(st.value)}
              dotClass={st.dotClass}
              label={st.shortLabel}
              count={statusCounts[st.value] ?? 0}
            />
          ))}
        </div>
      </div>

      {/* Main Database Table with Bold Clear Grid Dividers */}
      <div className="overflow-hidden rounded-xl border-2 border-slate-400/90 bg-white shadow-sm dark:border-slate-600 dark:bg-slate-900">
        {filteredPatients.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {patients.length === 0
                ? 'Chưa có bệnh nhân nào trong bảng dữ liệu'
                : 'Không có bản ghi nào khớp bộ lọc hiện tại'}
            </p>
            <div className="mt-3 flex justify-center gap-2">
              {(filter !== 'all' || searchQuery) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onFilterChange('all')
                    onSearchChange('')
                  }}
                >
                  Hiện tất cả
                </Button>
              )}
              <Button size="sm" onClick={onCreateNew}>
                <Plus className="h-4 w-4" />
                Thêm bệnh nhân
              </Button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1180px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b-2 border-slate-400 bg-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-200">
                  <th className="sticky left-0 z-20 w-[148px] sm:w-[205px] border-r-2 border-slate-400 bg-slate-100 px-2.5 sm:px-3 py-3 shadow-[4px_0_8px_-4px_rgba(15,23,42,0.12)] dark:border-slate-500 dark:bg-slate-800">
                    Bệnh nhân / Vị trí
                  </th>
                  <th className={cn('w-[122px] px-3 py-3', headerCellBorder)}>Trạng thái</th>
                  <th className={cn('w-[225px] px-3 py-3', headerCellBorder)}>
                    Chẩn đoán • TNM • ECOG
                  </th>
                  <th className={cn('w-[180px] px-3 py-3', headerCellBorder)}>Điều trị hiện tại</th>
                  <th className={cn('w-[220px] px-3 py-3', headerCellBorder)}>Vấn đề hiện tại</th>
                  <th className={cn('w-[220px] px-3 py-3', headerCellBorder)}>Ghi chú nhanh</th>
                  <th className={cn('w-[245px] px-3 py-3', headerCellBorder)}>
                    Kế hoạch / Việc hôm nay
                  </th>
                  <th className="w-[132px] px-2.5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredPatients.map((patient, rowIdx) => {
                  const age = getPatientAge(patient.birthYear)
                  const statusMeta = PATIENT_STATUS_MAP[patient.status]
                  const treatment = getLatestTreatmentText(patient)
                  const latestLab = [...patient.labs].sort((a, b) =>
                    b.date.localeCompare(a.date),
                  )[0]
                  const labAlerts = evaluateLabAlerts(latestLab)
                  const openIssues = patient.activeIssues.filter((i) => !i.resolved)
                  const sortedPlans = [...patient.planItems].sort((a, b) => {
                    if (a.done !== b.done) return a.done ? 1 : -1
                    return (a.dueDate || '9999').localeCompare(b.dueDate || '9999')
                  })
                  const isAddingHere = (f: 'issue' | 'note' | 'plan') =>
                    addingCell?.patientId === patient.id && addingCell.field === f
                  const isOddRow = rowIdx % 2 === 1

                  const rowBg =
                    patient.priority === 'urgent'
                      ? 'bg-rose-50/45 dark:bg-[#22131d]'
                      : isOddRow
                        ? 'bg-slate-50/75 dark:bg-slate-900/75'
                        : 'bg-white dark:bg-slate-900'

                  const stickyBg =
                    patient.priority === 'urgent'
                      ? 'bg-[#fff3f5] dark:bg-[#22131d]'
                      : isOddRow
                        ? 'bg-[#f8fafc] dark:bg-[#111a2c]'
                        : 'bg-white dark:bg-slate-900'

                  return (
                    <tr
                      key={patient.id}
                      className={cn(
                        'group align-top border-b-[1.5px] border-slate-300 last:border-b-0 transition-colors hover:bg-sky-50/70 dark:border-slate-700 dark:hover:bg-slate-800/70',
                        rowBg,
                      )}
                    >
                      {/* Col 1: Sticky Patient Identity with synchronized hover + compact mobile width */}
                      <td
                        className={cn(
                          'sticky left-0 z-10 border-r-2 border-slate-400/90 px-2.5 sm:px-3 py-2.5 shadow-[4px_0_8px_-4px_rgba(15,23,42,0.1)] transition-colors group-hover:bg-sky-50 dark:border-slate-500 dark:group-hover:bg-slate-800',
                          stickyBg,
                          patient.priority === 'urgent' && 'border-l-4 border-l-rose-500',
                          patient.priority === 'starred' && 'border-l-4 border-l-amber-400',
                        )}
                      >
                        <div className="flex items-start gap-1.5">
                          <button
                            type="button"
                            onClick={() => onTogglePriority(patient.id)}
                            title="Đổi mức ưu tiên (Bình thường → Sao → Cờ đỏ)"
                            className="mt-0.5 shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
                          >
                            {patient.priority === 'urgent' ? (
                              <Flag className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />
                            ) : patient.priority === 'starred' ? (
                              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                            ) : (
                              <Star className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => onSelectPatient(patient.id)}
                              className="text-left text-[13px] font-bold text-slate-900 hover:text-sky-700 dark:text-slate-50 dark:hover:text-sky-400 cursor-pointer leading-snug"
                            >
                              {patient.fullName}
                            </button>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                              {patient.patientCode && (
                                <span className="font-mono-num font-medium">
                                  {patient.patientCode}
                                </span>
                              )}
                              {(age !== null || patient.gender) && (
                                <span>
                                  • {[age !== null ? `${age}T` : null, patient.gender]
                                    .filter(Boolean)
                                    .join('/')}
                                </span>
                              )}
                            </div>
                            {patient.location && (
                              <div className="mt-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                                {patient.location}
                              </div>
                            )}
                            {patient.diagnosis.allergies && (
                              <div className="mt-1 inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/80 dark:text-rose-300">
                                <AlertTriangle className="h-2.5 w-2.5" />
                                Dị ứng
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Col 2: Status */}
                      <td className={cn('px-3 py-2.5', cellBorder)}>
                        <select
                          aria-label={`Trạng thái của ${patient.fullName}`}
                          value={patient.status}
                          onChange={(e) =>
                            onUpdatePatient({
                              ...patient,
                              status: e.target.value as PatientStatus,
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          className={cn(
                            'max-w-full rounded-full border px-2 py-1 text-[11px] font-semibold cursor-pointer focus:outline-none',
                            statusMeta.badgeClass,
                          )}
                        >
                          {PATIENT_STATUS_LIST.map((st) => (
                            <option
                              key={st.value}
                              value={st.value}
                              className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                            >
                              {st.shortLabel}
                            </option>
                          ))}
                        </select>
                        {labAlerts.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {labAlerts.slice(0, 2).map((al) => (
                              <span
                                key={al.field}
                                className={cn(
                                  'font-mono-num rounded px-1.5 py-0.5 text-[10px] font-semibold',
                                  al.severity === 'danger'
                                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
                                )}
                              >
                                {al.label} {al.value}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      {/* Col 3: Diagnosis + TNM + Stage + Biomarkers */}
                      <td className={cn('px-3 py-2.5 space-y-1.5', cellBorder)}>
                        <div className="font-medium text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                          {patient.diagnosis.primarySite || (
                            <span className="italic text-slate-500 dark:text-slate-400">
                              Chưa nhập chẩn đoán
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {patient.diagnosis.tnm && (
                            <span className="font-mono-num rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                              {patient.diagnosis.tnm}
                            </span>
                          )}
                          {patient.diagnosis.stage && (
                            <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                              GĐ {patient.diagnosis.stage}
                            </span>
                          )}
                          {patient.diagnosis.ecog !== undefined && (
                            <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              ECOG {patient.diagnosis.ecog}
                            </span>
                          )}
                        </div>
                        {patient.diagnosis.biomarkers.length > 0 && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-1">
                            {patient.diagnosis.biomarkers
                              .slice(0, 3)
                              .map((b) => `${b.name}: ${b.value}`)
                              .join(' • ')}
                          </div>
                        )}
                      </td>

                      {/* Col 4: Active Treatment */}
                      <td className={cn('px-3 py-2.5', cellBorder)}>
                        {treatment ? (
                          <div className="space-y-1">
                            <div className="font-medium text-slate-800 dark:text-slate-100 leading-snug line-clamp-2">
                              {treatment.primary}
                            </div>
                            {treatment.progress && (
                              <Badge className="font-mono-num border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                {treatment.progress}
                              </Badge>
                            )}
                          </div>
                        ) : (
                          <span className="italic text-slate-500 dark:text-slate-400">—</span>
                        )}
                      </td>

                      {/* Col 5: Active Issues + Quick [Thêm] & [Làm mới] */}
                      <td className={cn('px-3 py-2.5', cellBorder)}>
                        <div className="space-y-1.5">
                          {openIssues.length === 0 && !patient.activeIssuesFreeNote?.trim() ? (
                            <span className="italic text-slate-500 dark:text-slate-400">
                              Không có
                            </span>
                          ) : (
                            <div className="space-y-1">
                              {openIssues.map((iss) => (
                                <div
                                  key={iss.id}
                                  className="flex items-start justify-between gap-1 rounded-md border border-amber-200/80 bg-amber-50/80 px-2 py-1 text-[11px] text-slate-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-slate-200"
                                >
                                  <span className="leading-snug">
                                    {iss.title}
                                    {iss.ctcaeGrade ? (
                                      <strong className="ml-1 font-mono-num text-rose-600 dark:text-rose-400">
                                        G{iss.ctcaeGrade}
                                      </strong>
                                    ) : null}
                                  </span>
                                  <button
                                    type="button"
                                    title="Xóa vấn đề này"
                                    onClick={() =>
                                      onUpdatePatient({
                                        ...patient,
                                        activeIssues: patient.activeIssues.filter(
                                          (x) => x.id !== iss.id,
                                        ),
                                        updatedAt: new Date().toISOString(),
                                      })
                                    }
                                    className="text-slate-500 hover:text-rose-600 cursor-pointer shrink-0"
                                  >
                                    ×
                                  </button>
                                </div>
                              ))}
                              {patient.activeIssuesFreeNote?.trim() && (
                                <p className="text-[11px] text-slate-700 dark:text-slate-300 line-clamp-2 whitespace-pre-line">
                                  {patient.activeIssuesFreeNote}
                                </p>
                              )}
                            </div>
                          )}

                          {isAddingHere('issue') ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault()
                                submitInlineAdd(patient, 'issue')
                              }}
                              className="space-y-1.5 rounded-lg border border-sky-400 bg-white p-2 shadow-xs dark:border-sky-700 dark:bg-slate-950"
                            >
                              <input
                                autoFocus
                                list="table-issue-presets"
                                value={draftText}
                                onChange={(e) => setDraftText(e.target.value)}
                                placeholder="Triệu chứng / độc tính..."
                                className="w-full rounded border border-slate-300 px-2 py-1 text-xs focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                              />
                              <datalist id="table-issue-presets">
                                {ACTIVE_ISSUE_PRESETS.map((p) => (
                                  <option key={p.title} value={p.title} />
                                ))}
                              </datalist>
                              <div className="flex items-center gap-1">
                                <select
                                  value={draftGrade}
                                  onChange={(e) => setDraftGrade(e.target.value)}
                                  className="h-6 rounded border border-slate-300 px-1 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                                >
                                  <option value="">CTCAE</option>
                                  <option value="1">G1</option>
                                  <option value="2">G2</option>
                                  <option value="3">G3</option>
                                  <option value="4">G4</option>
                                </select>
                                <Button type="submit" size="xs" className="h-6 px-2 text-[11px]">
                                  Lưu
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="xs"
                                  className="h-6 px-1.5 text-[11px]"
                                  onClick={closeInlineAdd}
                                >
                                  Hủy
                                </Button>
                              </div>
                            </form>
                          ) : (
                            <CellQuickActions
                              onAdd={() => openInlineAdd(patient.id, 'issue')}
                              onReset={() => handleResetField(patient, 'issue')}
                              canReset={
                                openIssues.length > 0 ||
                                Boolean(patient.activeIssuesFreeNote?.trim())
                              }
                            />
                          )}
                        </div>
                      </td>

                      {/* Col 6: Pinned Quick Note + Quick [Thêm] & [Làm mới] */}
                      <td className={cn('px-3 py-2.5', cellBorder)}>
                        <div className="space-y-1.5">
                          {patient.pinnedRoundNote?.trim() ? (
                            <p className="whitespace-pre-line text-[11.5px] leading-relaxed text-slate-800 dark:text-slate-200 line-clamp-4">
                              {patient.pinnedRoundNote}
                            </p>
                          ) : (
                            <span className="italic text-slate-500 dark:text-slate-400">
                              Chưa có ghi chú
                            </span>
                          )}

                          {isAddingHere('note') ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault()
                                submitInlineAdd(patient, 'note')
                              }}
                              className="space-y-1.5 rounded-lg border border-sky-400 bg-white p-2 shadow-xs dark:border-sky-700 dark:bg-slate-950"
                            >
                              <textarea
                                autoFocus
                                rows={2}
                                value={draftText}
                                onChange={(e) => setDraftText(e.target.value)}
                                placeholder="Thêm ghi chú đi buồng..."
                                className="w-full rounded border border-slate-300 px-2 py-1 text-xs focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                              />
                              <div className="flex items-center gap-1">
                                <Button type="submit" size="xs" className="h-6 px-2 text-[11px]">
                                  Lưu
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="xs"
                                  className="h-6 px-1.5 text-[11px]"
                                  onClick={closeInlineAdd}
                                >
                                  Hủy
                                </Button>
                              </div>
                            </form>
                          ) : (
                            <CellQuickActions
                              onAdd={() => openInlineAdd(patient.id, 'note')}
                              onReset={() => handleResetField(patient, 'note')}
                              canReset={Boolean(patient.pinnedRoundNote?.trim())}
                            />
                          )}
                        </div>
                      </td>

                      {/* Col 7: Plan & Today's Tasks (Checkbox AFTER each task + Smart Reset) */}
                      <td className={cn('px-3 py-2.5', cellBorder)}>
                        <div className="space-y-1.5">
                          {sortedPlans.length === 0 ? (
                            <span className="italic text-slate-500 dark:text-slate-400">
                              Chưa có kế hoạch
                            </span>
                          ) : (
                            <ul className="space-y-1.5">
                              {sortedPlans.slice(0, 4).map((pl) => {
                                const due = compareDueDate(pl.dueDate)
                                return (
                                  <li
                                    key={pl.id}
                                    className="flex items-start justify-between gap-2 text-[11px]"
                                  >
                                    <span
                                      className={cn(
                                        'flex-1 leading-snug',
                                        pl.done
                                          ? 'line-through text-slate-400'
                                          : 'text-slate-800 dark:text-slate-200',
                                      )}
                                    >
                                      • {pl.title}
                                      {pl.dueDate && !pl.done && (
                                        <span
                                          className={cn(
                                            'ml-1 font-mono-num rounded px-1 py-0.2 text-[10px] font-semibold',
                                            due === 'overdue'
                                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                              : due === 'today'
                                                ? 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300'
                                                : 'text-slate-500 dark:text-slate-400',
                                          )}
                                        >
                                          {due === 'today'
                                            ? 'Hôm nay'
                                            : formatShortDate(pl.dueDate).slice(0, 5)}
                                        </span>
                                      )}
                                    </span>
                                    <input
                                      type="checkbox"
                                      checked={pl.done}
                                      onChange={() => handleTogglePlanItem(patient, pl.id)}
                                      title="Tích nếu đã hoàn thành"
                                      aria-label={`Hoàn thành: ${pl.title}`}
                                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-2 border-slate-400 accent-emerald-600 cursor-pointer"
                                    />
                                  </li>
                                )
                              })}
                              {sortedPlans.length > 4 && (
                                <li className="text-[10px] text-slate-500 dark:text-slate-400">
                                  +{sortedPlans.length - 4} việc khác...
                                </li>
                              )}
                            </ul>
                          )}

                          {isAddingHere('plan') ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault()
                                submitInlineAdd(patient, 'plan')
                              }}
                              className="space-y-1.5 rounded-lg border border-sky-400 bg-white p-2 shadow-xs dark:border-sky-700 dark:bg-slate-950"
                            >
                              <input
                                autoFocus
                                value={draftText}
                                onChange={(e) => setDraftText(e.target.value)}
                                placeholder="Việc cần làm / hẹn khám..."
                                className="w-full rounded border border-slate-300 px-2 py-1 text-xs focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                              />
                              <div className="flex items-center gap-1">
                                <input
                                  type="date"
                                  value={draftDate}
                                  onChange={(e) => setDraftDate(e.target.value)}
                                  className="h-6 rounded border border-slate-300 px-1 font-mono-num text-[10px] dark:border-slate-700 dark:bg-slate-900"
                                />
                                <Button type="submit" size="xs" className="h-6 px-2 text-[11px]">
                                  Lưu
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="xs"
                                  className="h-6 px-1.5 text-[11px]"
                                  onClick={closeInlineAdd}
                                >
                                  Hủy
                                </Button>
                              </div>
                            </form>
                          ) : (
                            <CellQuickActions
                              onAdd={() => openInlineAdd(patient.id, 'plan')}
                              onReset={() => handleResetField(patient, 'plan')}
                              canReset={sortedPlans.length > 0}
                              resetTitle="Dọn việc hôm nay/đã xong trước (giữ lịch hẹn sắp tới)"
                            />
                          )}
                        </div>
                      </td>

                      {/* Col 8: Tighter 2-Row Action Cluster */}
                      <td className="px-2.5 py-2.5">
                        <div className="flex flex-col gap-1.5">
                          <Button
                            size="xs"
                            variant="primary"
                            onClick={() => onSelectPatient(patient.id)}
                            className="w-full justify-center"
                          >
                            Chi tiết
                            <ArrowRight className="h-3 w-3" />
                          </Button>

                          {confirmDeleteId === patient.id ? (
                            <div className="flex gap-1">
                              <Button
                                size="xs"
                                variant="danger"
                                className="flex-1 px-1.5 text-[10px]"
                                onClick={() => {
                                  onDeletePatient(patient.id)
                                  setConfirmDeleteId(null)
                                }}
                              >
                                Xóa hẳn
                              </Button>
                              <Button
                                size="xs"
                                variant="ghost"
                                className="px-1.5 text-[10px]"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Hủy
                              </Button>
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 gap-1">
                              <button
                                type="button"
                                onClick={() => handleQuickCopy(patient)}
                                title="Copy báo cáo giao ban 1 chạm"
                                className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-slate-300 bg-white px-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                {copiedId === patient.id ? (
                                  <Check className="h-3 w-3 text-emerald-500" />
                                ) : (
                                  <ClipboardCopy className="h-3 w-3" />
                                )}
                                <span className="truncate">
                                  {copiedId === patient.id ? 'Đã copy' : 'Copy'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(patient.id)}
                                title="Xóa hoàn toàn bệnh nhân này"
                                className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-rose-200 bg-rose-50/80 px-1.5 text-[11px] font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Xóa</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function FilterPill({
  active,
  onClick,
  label,
  count,
  dotClass,
}: {
  active: boolean
  onClick: () => void
  label: string
  count: number
  dotClass?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
        active
          ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-400 dark:bg-sky-500 dark:text-slate-950'
          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800',
      )}
    >
      {dotClass && (
        <span className={cn('h-1.5 w-1.5 rounded-full', active ? 'bg-current' : dotClass)} />
      )}
      <span>{label}</span>
      <span
        className={cn(
          'font-mono-num text-[10px]',
          active ? 'opacity-90' : 'text-slate-500 dark:text-slate-400',
        )}
      >
        {count}
      </span>
    </button>
  )
}

function CellQuickActions({
  onAdd,
  onReset,
  canReset,
  resetTitle,
}: {
  onAdd: () => void
  onReset: () => void
  canReset: boolean
  resetTitle?: string
}) {
  return (
    <div className="flex items-center gap-1 pt-0.5">
      <button
        type="button"
        onClick={onAdd}
        className="inline-flex items-center gap-0.5 rounded-md border border-sky-300 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60 cursor-pointer"
      >
        <Plus className="h-2.5 w-2.5" />
        Thêm
      </button>
      <button
        type="button"
        onClick={onReset}
        disabled={!canReset}
        title={resetTitle || 'Xóa nhanh để nhập thông tin mới'}
        className="inline-flex items-center gap-0.5 rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 disabled:pointer-events-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-rose-900 dark:hover:bg-rose-950/50 dark:hover:text-rose-300 cursor-pointer"
      >
        <RotateCcw className="h-2.5 w-2.5" />
        Làm mới
      </button>
    </div>
  )
}
