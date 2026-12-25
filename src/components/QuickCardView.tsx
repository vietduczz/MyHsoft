import * as React from 'react'
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Flag,
  MapPin,
  Pin,
  Plus,
  Search,
  Star,
  Syringe,
  X,
  Zap,
} from 'lucide-react'
import {
  PATIENT_STATUS_LIST,
  PATIENT_STATUS_MAP,
  type Patient,
  type PatientStatus,
} from '@/types/patient'
import { evaluateLabAlerts } from '@/lib/clinicalCalculators'
import {
  compareDueDate,
  formatShortDate,
  generateHandoverSummary,
  getPatientAge,
  getTodayIso,
} from '@/lib/handoverSummary'
import { Badge, Button } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'

export type FilterKey = 'all' | 'priority' | 'due_today' | PatientStatus

function stripVietnamese(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
}

function getActiveTreatmentProgress(patient: Patient): {
  label: string
  detail: string
  percent?: number
  type: 'chemo' | 'radio' | 'surgery'
} | null {
  const treatments = patient.treatments
  if (treatments.length === 0) return null
  // Prefer ongoing systemic or radiotherapy with incomplete progress
  const active =
    [...treatments]
      .reverse()
      .find(
        (t) =>
          (t.modality === 'systemic' &&
            t.cyclesPlanned &&
            (t.cyclesCompleted ?? 0) < t.cyclesPlanned) ||
          (t.modality === 'radiotherapy' &&
            t.fractionsPlanned &&
            (t.fractionsCompleted ?? 0) < t.fractionsPlanned),
      ) ?? treatments[treatments.length - 1]

  if (active.modality === 'systemic') {
    const done = active.cyclesCompleted ?? 0
    const total = active.cyclesPlanned
    const pct = total && total > 0 ? Math.min(100, Math.round((done / total) * 100)) : undefined
    return {
      label: active.regimen,
      detail: total ? `Chu kỳ ${done}/${total}` : `${done} chu kỳ`,
      percent: pct,
      type: 'chemo',
    }
  }
  if (active.modality === 'radiotherapy') {
    const done = active.fractionsCompleted ?? 0
    const total = active.fractionsPlanned
    const pct = total && total > 0 ? Math.min(100, Math.round((done / total) * 100)) : undefined
    return {
      label: `${active.technique ? `${active.technique} • ` : ''}${active.targetRegion}`,
      detail: total
        ? `${done}/${total} fx${active.totalDoseGy ? ` (${active.totalDoseGy} Gy)` : ''}`
        : active.totalDoseGy
          ? `${active.totalDoseGy} Gy`
          : 'Đang xạ trị',
      percent: pct,
      type: 'radio',
    }
  }
  return {
    label: `PT: ${active.procedure}`,
    detail: [active.margin, active.date ? formatShortDate(active.date) : null]
      .filter(Boolean)
      .join(' • '),
    type: 'surgery',
  }
}

function hasDueTodayOrOverdue(patient: Patient): boolean {
  return patient.planItems.some(
    (item) =>
      !item.done &&
      (compareDueDate(item.dueDate) === 'today' || compareDueDate(item.dueDate) === 'overdue'),
  )
}

function getUpcomingCyclesCount(patients: Patient[]): number {
  const today = getTodayIso()
  const nextWeek = new Date()
  nextWeek.setDate(nextWeek.getDate() + 7)
  const limitIso = `${nextWeek.getFullYear()}-${String(nextWeek.getMonth() + 1).padStart(2, '0')}-${String(nextWeek.getDate()).padStart(2, '0')}`

  let count = 0
  for (const p of patients) {
    for (const t of p.treatments) {
      if (t.modality === 'systemic' && t.nextCycleDate && t.nextCycleDate >= today && t.nextCycleDate <= limitIso) {
        count++
      }
      if (t.modality === 'radiotherapy' && t.expectedEndDate && t.expectedEndDate >= today && t.expectedEndDate <= limitIso) {
        count++
      }
    }
  }
  return count
}

export function QuickCardView({
  patients,
  filter,
  onFilterChange,
  searchQuery,
  onSearchChange,
  onSelectPatient,
  onTogglePriority,
  onCreateNew,
}: {
  patients: Patient[]
  filter: FilterKey
  onFilterChange: (f: FilterKey) => void
  searchQuery: string
  onSearchChange: (q: string) => void
  onSelectPatient: (id: string) => void
  onTogglePriority: (id: string) => void
  onCreateNew: () => void
}) {
  const [copiedId, setCopiedId] = React.useState<string | null>(null)

  const priorityCount = React.useMemo(
    () => patients.filter((p) => p.priority !== 'normal').length,
    [patients],
  )
  const dueTodayCount = React.useMemo(
    () => patients.filter(hasDueTodayOrOverdue).length,
    [patients],
  )
  const upcomingCycleCount = React.useMemo(
    () => getUpcomingCyclesCount(patients),
    [patients],
  )

  const statusCounts = React.useMemo(() => {
    const map: Record<string, number> = {}
    for (const p of patients) {
      map[p.status] = (map[p.status] ?? 0) + 1
    }
    return map
  }, [patients])

  const filteredPatients = React.useMemo(() => {
    const q = stripVietnamese(searchQuery.trim())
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
                    : t.procedure,
              )
              .join(' '),
            p.pinnedRoundNote,
          ]
            .filter(Boolean)
            .join(' '),
        )
        return haystack.includes(q)
      })
      .sort((a, b) => {
        const prioRank = { urgent: 0, starred: 1, normal: 2 }
        if (prioRank[a.priority] !== prioRank[b.priority]) {
          return prioRank[a.priority] - prioRank[b.priority]
        }
        const aDue = hasDueTodayOrOverdue(a) ? 0 : 1
        const bDue = hasDueTodayOrOverdue(b) ? 0 : 1
        if (aDue !== bDue) return aDue - bDue
        return b.updatedAt.localeCompare(a.updatedAt)
      })
  }, [patients, filter, searchQuery])

  const handleQuickCopy = (e: React.MouseEvent, patient: Patient) => {
    e.stopPropagation()
    const summary = generateHandoverSummary(patient, 'brief')
    navigator.clipboard?.writeText(summary).catch(() => {})
    setCopiedId(patient.id)
    setTimeout(() => setCopiedId((curr) => (curr === patient.id ? null : curr)), 1800)
  }

  return (
    <div className="space-y-4">
      {/* Compact Rounds Overview Strip */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => onFilterChange(filter === 'priority' ? 'all' : 'priority')}
          className={cn(
            'clinical-card rounded-xl p-3 text-left cursor-pointer transition-all',
            filter === 'priority' && 'ring-2 ring-rose-500/60 border-rose-300 dark:border-rose-700',
          )}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Cần lưu ý
            </span>
            <Flag className="h-3.5 w-3.5 text-rose-500" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono-num text-xl font-bold text-slate-900 dark:text-white">
              {priorityCount}
            </span>
            <span className="text-[11px] text-slate-500 hidden sm:inline">ca ưu tiên</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onFilterChange(filter === 'due_today' ? 'all' : 'due_today')}
          className={cn(
            'clinical-card rounded-xl p-3 text-left cursor-pointer transition-all',
            filter === 'due_today' && 'ring-2 ring-sky-500/60 border-sky-300 dark:border-sky-700',
          )}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Việc hôm nay
            </span>
            <CalendarClock className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono-num text-xl font-bold text-slate-900 dark:text-white">
              {dueTodayCount}
            </span>
            <span className="text-[11px] text-slate-500 hidden sm:inline">BN đến hạn</span>
          </div>
        </button>

        <div className="clinical-card rounded-xl p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Chu kỳ 7 ngày
            </span>
            <Syringe className="h-3.5 w-3.5 text-violet-500" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono-num text-xl font-bold text-slate-900 dark:text-white">
              {upcomingCycleCount}
            </span>
            <span className="text-[11px] text-slate-500 hidden sm:inline">lịch hóa/xạ</span>
          </div>
        </div>
      </div>

      {/* Instant Search + Filter Chips */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm nhanh tên, mã BN, chẩn đoán, TNM, phác đồ, phòng..."
            className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-9 text-sm text-slate-900 shadow-2xs placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Xóa tìm kiếm"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <FilterChip
            active={filter === 'all'}
            onClick={() => onFilterChange('all')}
            label={`Tất cả (${patients.length})`}
          />
          <FilterChip
            active={filter === 'priority'}
            onClick={() => onFilterChange('priority')}
            label={`⭐ Ưu tiên (${priorityCount})`}
          />
          <FilterChip
            active={filter === 'due_today'}
            onClick={() => onFilterChange('due_today')}
            label={`📌 Việc hôm nay (${dueTodayCount})`}
          />
          {PATIENT_STATUS_LIST.map((st) => {
            const count = statusCounts[st.value] ?? 0
            return (
              <FilterChip
                key={st.value}
                active={filter === st.value}
                onClick={() => onFilterChange(st.value)}
                dotClass={st.dotClass}
                label={`${st.shortLabel}${count > 0 ? ` (${count})` : ''}`}
              />
            )
          })}
        </div>
      </div>

      {/* Patient Quick Cards Grid */}
      {filteredPatients.length === 0 ? (
        <div className="clinical-card rounded-2xl p-8 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            {patients.length === 0
              ? 'Chưa có hồ sơ bệnh nhân nào'
              : 'Không tìm thấy bệnh nhân phù hợp bộ lọc'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {patients.length === 0
              ? 'Bấm "+ Thêm bệnh nhân" để bắt đầu tạo hồ sơ đầu tiên.'
              : 'Thử đổi từ khóa tìm kiếm hoặc chọn "Tất cả".'}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            {filter !== 'all' || searchQuery ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  onFilterChange('all')
                  onSearchChange('')
                }}
              >
                Xóa bộ lọc
              </Button>
            ) : null}
            <Button size="sm" onClick={onCreateNew}>
              <Plus className="h-4 w-4" />
              Thêm bệnh nhân
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filteredPatients.map((patient) => (
            <PatientQuickCard
              key={patient.id}
              patient={patient}
              copied={copiedId === patient.id}
              onClick={() => onSelectPatient(patient.id)}
              onTogglePriority={(e) => {
                e.stopPropagation()
                onTogglePriority(patient.id)
              }}
              onQuickCopy={(e) => handleQuickCopy(e, patient)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function FilterChip({
  active,
  onClick,
  label,
  dotClass,
}: {
  active: boolean
  onClick: () => void
  label: string
  dotClass?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
        active
          ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-400 dark:bg-sky-500 dark:text-slate-950'
          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800',
      )}
    >
      {dotClass && <span className={cn('h-1.5 w-1.5 rounded-full', active ? 'bg-current' : dotClass)} />}
      {label}
    </button>
  )
}

function PatientQuickCard({
  patient,
  copied,
  onClick,
  onTogglePriority,
  onQuickCopy,
}: {
  patient: Patient
  copied: boolean
  onClick: () => void
  onTogglePriority: (e: React.MouseEvent) => void
  onQuickCopy: (e: React.MouseEvent) => void
}) {
  const statusMeta = PATIENT_STATUS_MAP[patient.status]
  const age = getPatientAge(patient.birthYear)
  const progress = getActiveTreatmentProgress(patient)
  const latestLab = [...patient.labs].sort((a, b) => b.date.localeCompare(a.date))[0]
  const labAlerts = evaluateLabAlerts(latestLab)
  const openIssues = patient.activeIssues.filter((i) => !i.resolved)
  const nextPlans = patient.planItems
    .filter((p) => !p.done)
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
  const topPlan = nextPlans[0]
  const topPlanDue = compareDueDate(topPlan?.dueDate)

  return (
    <article
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onClick()
        }
      }}
      className={cn(
        'clinical-card clinical-card-interactive relative rounded-2xl p-4 text-left cursor-pointer',
        patient.priority === 'urgent' &&
          'border-l-4 border-l-rose-500 dark:border-l-rose-500',
        patient.priority === 'starred' &&
          'border-l-4 border-l-amber-400 dark:border-l-amber-400',
      )}
    >
      {/* Row 1: Name, Code, Status, Priority & 1-Tap Copy */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-50 truncate">
              {patient.fullName}
            </h3>
            {patient.patientCode && (
              <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                {patient.patientCode}
              </span>
            )}
            {(age !== null || patient.gender) && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                • {[age !== null ? `${age}T` : null, patient.gender].filter(Boolean).join('/')}
              </span>
            )}
          </div>
          {patient.location && (
            <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
              <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
              <span className="truncate">{patient.location}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Badge className={statusMeta.badgeClass}>{statusMeta.shortLabel}</Badge>
          <button
            type="button"
            onClick={onTogglePriority}
            title="Đổi mức ưu tiên (Bình thường → Gắn sao → Cờ đỏ)"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {patient.priority === 'urgent' ? (
              <Flag className="h-4 w-4 fill-rose-500 text-rose-500" />
            ) : patient.priority === 'starred' ? (
              <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
            ) : (
              <Star className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={onQuickCopy}
            title="Copy tóm tắt giao ban 1 chạm"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-sky-600 dark:hover:bg-slate-800 dark:hover:text-sky-400 cursor-pointer"
          >
            {copied ? (
              <Check className="h-4 w-4 text-emerald-500" />
            ) : (
              <ClipboardCopy className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Row 2: Diagnosis + TNM + Stage + ECOG + Biomarkers */}
      <div className="mt-2.5 space-y-1.5">
        <p className="text-sm font-medium text-slate-800 dark:text-slate-100 line-clamp-2 leading-snug">
          {patient.diagnosis.primarySite || (
            <span className="italic text-slate-400">Chưa cập nhật chẩn đoán</span>
          )}
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          {patient.diagnosis.tnm && (
            <span className="font-mono-num rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {patient.diagnosis.tnm}
            </span>
          )}
          {patient.diagnosis.stage && (
            <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
              GĐ {patient.diagnosis.stage}
            </span>
          )}
          {patient.diagnosis.ecog !== undefined && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              ECOG {patient.diagnosis.ecog}
            </span>
          )}
          {patient.diagnosis.biomarkers.slice(0, 3).map((bm) => (
            <span
              key={bm.id}
              className={cn(
                'rounded-md px-1.5 py-0.5 text-[11px] font-medium',
                bm.highlight === 'positive'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : bm.highlight === 'negative'
                    ? 'bg-slate-100 text-slate-500 dark:bg-slate-800/80 dark:text-slate-400'
                    : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
              )}
            >
              {bm.name}: {bm.value}
            </span>
          ))}
        </div>
      </div>

      {/* Row 3: Treatment Progress Bar */}
      {progress && (
        <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/50">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200 truncate">
              {progress.type === 'radio' ? (
                <Zap className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              ) : (
                <Syringe className="h-3.5 w-3.5 shrink-0 text-violet-500" />
              )}
              <span className="truncate">{progress.label}</span>
            </span>
            <span className="font-mono-num shrink-0 font-semibold text-slate-700 dark:text-slate-200">
              {progress.detail}
            </span>
          </div>
          {progress.percent !== undefined && (
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <div
                className={cn(
                  'h-full rounded-full transition-all',
                  progress.type === 'radio' ? 'bg-amber-500' : 'bg-sky-600 dark:bg-sky-400',
                )}
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Row 4: Alerts (Allergies / Critical Labs / Active Issues) */}
      {(patient.diagnosis.allergies || labAlerts.length > 0 || openIssues.length > 0) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {patient.diagnosis.allergies && (
            <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              <AlertTriangle className="h-3 w-3 shrink-0" />
              Dị ứng
            </span>
          )}
          {labAlerts.slice(0, 2).map((al) => (
            <span
              key={al.field}
              className={cn(
                'font-mono-num inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium',
                al.severity === 'danger'
                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
              )}
            >
              {al.label} {al.value}
            </span>
          ))}
          {openIssues.slice(0, 2).map((iss) => (
            <span
              key={iss.id}
              className="inline-flex items-center gap-1 rounded-md bg-orange-50 px-2 py-0.5 text-[11px] font-medium text-orange-700 dark:bg-orange-950/50 dark:text-orange-300"
            >
              {iss.title}
              {iss.ctcaeGrade ? ` G${iss.ctcaeGrade}` : ''}
            </span>
          ))}
        </div>
      )}

      {/* Row 5: Pinned Round Note + Next Plan */}
      {(patient.pinnedRoundNote || topPlan) && (
        <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
          {patient.pinnedRoundNote && (
            <div className="flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
              <p className="line-clamp-2 leading-relaxed">{patient.pinnedRoundNote}</p>
            </div>
          )}
          {topPlan && (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 truncate">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate">{topPlan.title}</span>
                {nextPlans.length > 1 && (
                  <span className="text-[11px] text-slate-400 shrink-0">
                    +{nextPlans.length - 1}
                  </span>
                )}
              </span>
              {topPlan.dueDate && (
                <span
                  className={cn(
                    'font-mono-num shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium',
                    topPlanDue === 'overdue'
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                      : topPlanDue === 'today'
                        ? 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300'
                        : 'text-slate-500 dark:text-slate-400',
                  )}
                >
                  {topPlanDue === 'today'
                    ? 'Hôm nay'
                    : topPlanDue === 'overdue'
                      ? `Quá hạn ${formatShortDate(topPlan.dueDate).slice(0, 5)}`
                      : formatShortDate(topPlan.dueDate).slice(0, 5)}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  )
}
