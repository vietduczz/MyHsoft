import * as React from 'react'
import {
  AlertTriangle,
  Calculator,
  CalendarClock,
  Database,
  FileUp,
  Moon,
  Plus,
  RotateCcw,
  Stethoscope,
  Sun,
  Table2,
  UserRound,
} from 'lucide-react'
import type { Patient } from '@/types/patient'
import { createDemoPatients } from '@/data/demoPatients'
import {
  PATIENTS_STORAGE_KEY,
  applyTheme,
  createId,
  loadPatients,
  loadTheme,
  normalizePatient,
  savePatients,
} from '@/lib/storage'
import type { ExtractedClinicalData } from '@/lib/clinicalExtractor'
import { getTodayIso } from '@/lib/handoverSummary'
import { PatientDatabaseTable, type FilterKey } from '@/components/PatientDatabaseTable'
import { PatientDetailView } from '@/components/PatientDetailView'
import { PatientFormModal } from '@/components/PatientFormModal'
import { SmartImportModal, type ImportSelection } from '@/components/SmartImportModal'
import { CalculatorsDrawer } from '@/components/CalculatorsDrawer'
import { SettingsBackupModal } from '@/components/SettingsBackupModal'
import { Button } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'

interface ToastState {
  id: number
  message: string
  undo?: () => void
}

function readPatientIdFromHash(): string | null {
  try {
    const hash = window.location.hash || ''
    const match = hash.match(/^#pt=([^&]+)/)
    return match?.[1] ? decodeURIComponent(match[1]) : null
  } catch {
    return null
  }
}

function writePatientIdToHash(id: string | null): void {
  try {
    const target = id ? `#pt=${encodeURIComponent(id)}` : ''
    if (window.location.hash !== target) {
      if (target) {
        window.location.hash = target
      } else {
        window.history.pushState(null, '', window.location.pathname + window.location.search)
      }
    }
  } catch {
    // ignore hash errors in restricted contexts
  }
}

function mergeExtractedIntoPatient(
  base: Patient,
  extracted: ExtractedClinicalData,
  selection: ImportSelection,
): Patient {
  const now = new Date().toISOString()
  const next: Patient = {
    ...base,
    diagnosis: { ...base.diagnosis, biomarkers: [...base.diagnosis.biomarkers] },
    labs: [...base.labs],
    tumorMarkers: [...base.tumorMarkers],
    imaging: [...base.imaging],
    updatedAt: now,
  }

  if (selection.applyDemographics) {
    if (extracted.patientCode && !next.patientCode) next.patientCode = extracted.patientCode
    if (extracted.fullName && (!next.fullName || next.fullName === 'Bệnh nhân mới')) {
      next.fullName = extracted.fullName
    }
    if (extracted.birthYear && !next.birthYear) next.birthYear = extracted.birthYear
    if (extracted.gender && !next.gender) next.gender = extracted.gender
  }

  if (selection.applyDiagnosis) {
    if (extracted.primarySite) next.diagnosis.primarySite = extracted.primarySite
    if (extracted.pathology) next.diagnosis.pathology = extracted.pathology
    if (extracted.histologicGrade) next.diagnosis.histologicGrade = extracted.histologicGrade
    if (extracted.tnmType) next.diagnosis.tnmType = extracted.tnmType
    if (extracted.tnm) next.diagnosis.tnm = extracted.tnm
    if (extracted.stage) next.diagnosis.stage = extracted.stage
    if (extracted.ecog !== undefined) next.diagnosis.ecog = extracted.ecog
  }

  if (selection.applyBiomarkers && extracted.biomarkers.length > 0) {
    for (const bm of extracted.biomarkers) {
      const idx = next.diagnosis.biomarkers.findIndex(
        (existing) => existing.name.toLowerCase() === bm.name.toLowerCase(),
      )
      if (idx >= 0) {
        next.diagnosis.biomarkers[idx] = { ...bm, id: next.diagnosis.biomarkers[idx].id }
      } else {
        next.diagnosis.biomarkers.push(bm)
      }
    }
  }

  if (selection.applyLabPanel && extracted.labPanel) {
    next.labs.unshift({
      id: createId('lab'),
      date: extracted.labPanel.date || getTodayIso(),
      wbc: extracted.labPanel.wbc,
      anc: extracted.labPanel.anc,
      neutrophilPct: extracted.labPanel.neutrophilPct,
      hb: extracted.labPanel.hb,
      plt: extracted.labPanel.plt,
      creatinine: extracted.labPanel.creatinine,
      egfr: extracted.labPanel.egfr,
      ast: extracted.labPanel.ast,
      alt: extracted.labPanel.alt,
      bilirubinTotal: extracted.labPanel.bilirubinTotal,
    })
  }

  if (selection.applyTumorMarkers && extracted.tumorMarkers.length > 0) {
    next.tumorMarkers.push(...extracted.tumorMarkers)
  }

  if (selection.applyImaging && extracted.imaging) {
    next.imaging.unshift({
      id: createId('img'),
      ...extracted.imaging,
    })
  }

  return next
}

export default function App() {
  const [patients, setPatients] = React.useState<Patient[]>(() => loadPatients())
  const [selectedId, setSelectedIdState] = React.useState<string | null>(() =>
    readPatientIdFromHash(),
  )
  const [filter, setFilter] = React.useState<FilterKey>('all')
  const [searchQuery, setSearchQuery] = React.useState('')
  const [theme, setTheme] = React.useState<'light' | 'dark'>(() => loadTheme())
  const [storageWarning, setStorageWarning] = React.useState<string | null>(null)

  const [formOpen, setFormOpen] = React.useState(false)
  const [editingPatient, setEditingPatient] = React.useState<Patient | null>(null)
  const [importOpen, setImportOpen] = React.useState(false)
  const [calcOpen, setCalcOpen] = React.useState(false)
  const [settingsOpen, setSettingsOpen] = React.useState(false)
  const [toast, setToast] = React.useState<ToastState | null>(null)

  const toastTimerRef = React.useRef<number | null>(null)

  const setSelectedId = React.useCallback((id: string | null) => {
    setSelectedIdState(id)
    writePatientIdToHash(id)
  }, [])

  // Sync browser Back/Forward & phone back gesture with selected patient
  React.useEffect(() => {
    const onHashOrPop = () => {
      setSelectedIdState(readPatientIdFromHash())
    }
    window.addEventListener('hashchange', onHashOrPop)
    window.addEventListener('popstate', onHashOrPop)
    return () => {
      window.removeEventListener('hashchange', onHashOrPop)
      window.removeEventListener('popstate', onHashOrPop)
    }
  }, [])

  // Persist to localStorage & alert immediately if quota/storage fails
  React.useEffect(() => {
    const res = savePatients(patients)
    setStorageWarning(res.ok ? null : (res.error ?? 'Không thể lưu dữ liệu vào trình duyệt.'))
  }, [patients])

  // Multi-tab real-time sync (prevents tab A overwriting tab B)
  React.useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === PATIENTS_STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue)
          if (Array.isArray(parsed)) {
            setPatients(parsed.map(normalizePatient))
          }
        } catch {
          // ignore invalid external payload
        }
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  React.useEffect(() => {
    applyTheme(theme)
  }, [theme])

  const showToast = React.useCallback((message: string, undo?: () => void) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    const id = Date.now()
    setToast({ id, message, undo })
    toastTimerRef.current = window.setTimeout(
      () => setToast((curr) => (curr?.id === id ? null : curr)),
      undo ? 6000 : 2600,
    )
  }, [])

  const activePatient = React.useMemo(
    () => patients.find((p) => p.id === selectedId) ?? null,
    [patients, selectedId],
  )

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }

  const handleSavePatient = (saved: Patient) => {
    setPatients((prev) => {
      const exists = prev.some((p) => p.id === saved.id)
      return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev]
    })
    setSelectedId(saved.id)
    showToast(editingPatient ? 'Đã cập nhật hồ sơ bệnh nhân.' : 'Đã tạo hồ sơ bệnh nhân mới.')
    setEditingPatient(null)
  }

  const handleUpdatePatient = React.useCallback((updated: Patient) => {
    setPatients((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
  }, [])

  const handleDeletePatient = (id: string) => {
    const target = patients.find((p) => p.id === id)
    if (!target) return
    setPatients((prev) => prev.filter((p) => p.id !== id))
    if (selectedId === id) setSelectedId(null)
    showToast(`Đã xóa hoàn toàn hồ sơ ${target.fullName}.`, () => {
      setPatients((prev) => [target, ...prev])
    })
  }

  const handleTogglePriority = (id: string) => {
    setPatients((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p
        const next =
          p.priority === 'normal'
            ? 'starred'
            : p.priority === 'starred'
              ? 'urgent'
              : 'normal'
        return { ...p, priority: next, updatedAt: new Date().toISOString() }
      }),
    )
  }

  const handleApplyExtracted = (
    extracted: ExtractedClinicalData,
    selection: ImportSelection,
  ) => {
    if (activePatient) {
      const merged = mergeExtractedIntoPatient(activePatient, extracted, selection)
      handleUpdatePatient(merged)
      showToast('Đã điền dữ liệu trích xuất vào hồ sơ hiện tại.')
    } else {
      const now = new Date().toISOString()
      const blank: Patient = {
        id: createId('pt'),
        patientCode: extracted.patientCode || '',
        fullName: extracted.fullName || 'Bệnh nhân mới',
        status: 'inpatient',
        priority: 'normal',
        diagnosis: { biomarkers: [] },
        treatments: [],
        tumorMarkers: [],
        labs: [],
        imaging: [],
        activeIssues: [],
        planItems: [],
        createdAt: now,
        updatedAt: now,
      }
      const created = mergeExtractedIntoPatient(blank, extracted, selection)
      setPatients((prev) => [created, ...prev])
      setSelectedId(created.id)
      showToast('Đã tạo hồ sơ mới từ tài liệu trích xuất.')
    }
  }

  const handleImportJson = (incoming: Patient[], mode: 'merge' | 'replace') => {
    if (mode === 'replace') {
      setPatients(incoming)
      setSelectedId(null)
    } else {
      setPatients((prev) => {
        const map = new Map(prev.map((p) => [p.id, p]))
        for (const item of incoming) {
          map.set(item.id, item)
        }
        return Array.from(map.values())
      })
    }
  }

  const handleClearDemoData = () => {
    const removed = patients.filter((p) => p.id.startsWith('pt_demo_'))
    if (removed.length === 0) return
    setPatients((prev) => prev.filter((p) => !p.id.startsWith('pt_demo_')))
    if (selectedId?.startsWith('pt_demo_')) setSelectedId(null)
    showToast(`Đã xóa ${removed.length} hồ sơ mẫu.`, () => {
      setPatients((prev) => [...removed, ...prev])
    })
  }

  const handleRestoreDemoData = () => {
    const demo = createDemoPatients()
    setPatients((prev) => {
      const existingIds = new Set(prev.map((p) => p.id))
      const toAdd = demo.filter((d) => !existingIds.has(d.id))
      return [...toAdd, ...prev]
    })
    showToast('Đã nạp lại dữ liệu mẫu.')
  }

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Sticky Clinical Top Bar */}
      <header className="glass-header sticky top-0 z-30 border-b border-slate-200/90 dark:border-slate-800">
        <div className="mx-auto flex h-13 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-5">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="flex items-center gap-2 text-left cursor-pointer group shrink-0"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-600 text-white shadow-xs group-hover:bg-sky-700 transition-colors dark:bg-sky-500 dark:text-slate-950">
                <Stethoscope className="h-4.5 w-4.5" />
              </div>
              <div className="hidden sm:block">
                <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-white leading-none">
                  MyHsoft
                </div>
                <div className="mt-0.5 text-[10.5px] text-slate-600 dark:text-slate-400 leading-none">
                  Database Bệnh nhân Ung thư
                </div>
              </div>
            </button>

            {/* Distinguished Navy Nameplate — visibly prominent & never mistaken for a blue CTA button */}
            <div className="inline-flex items-center gap-1.5 rounded-lg border-2 border-sky-400/90 bg-slate-900 px-2.5 py-1 sm:px-3.5 text-xs sm:text-[13px] font-bold tracking-wide text-white shadow-sm dark:border-sky-400 dark:bg-slate-100 dark:text-slate-950 truncate">
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-sky-400/20 text-sky-300 dark:bg-sky-600/15 dark:text-sky-700 shrink-0">
                <UserRound className="h-3 w-3" />
              </span>
              <span className="truncate">BSNT. Hồ Đức Việt</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Mobile quick Smart Import button */}
            <Button
              variant="outline"
              size="icon"
              className="h-8.5 w-8.5 sm:hidden"
              onClick={() => setImportOpen(true)}
              aria-label="Đọc PDF / Ảnh"
              title="Đọc PDF / Ảnh"
            >
              <FileUp className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            </Button>

            {/* Desktop Tools */}
            <Button
              variant="outline"
              size="xs"
              className="hidden sm:inline-flex h-8.5 px-2.5"
              onClick={() => setImportOpen(true)}
            >
              <FileUp className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              Đọc PDF / Ảnh
            </Button>
            <Button
              variant="outline"
              size="xs"
              className="hidden sm:inline-flex h-8.5 px-2.5"
              onClick={() => setCalcOpen(true)}
            >
              <Calculator className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
              BSA / CrCl
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8.5 w-8.5"
              onClick={handleToggleTheme}
              aria-label="Chuyển chế độ Sáng / Tối"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-slate-700" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="hidden sm:inline-flex h-8.5 w-8.5"
              onClick={() => setSettingsOpen(true)}
              aria-label="Sao lưu và Cài đặt"
            >
              <Database className="h-4 w-4" />
            </Button>
            {/* Show + Thêm BN in header only when inside Patient Detail View (avoids duplicate button on table view) */}
            {activePatient && (
              <Button
                size="xs"
                className="hidden sm:inline-flex h-8.5 px-3"
                onClick={() => {
                  setEditingPatient(null)
                  setFormOpen(true)
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm BN
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Storage Quota Warning Banner */}
      {storageWarning && (
        <div className="border-b border-rose-300 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              {storageWarning}
            </span>
            <Button size="xs" variant="danger" onClick={() => setSettingsOpen(true)}>
              Xuất Backup ngay
            </Button>
          </div>
        </div>
      )}

      {/* Full-Width Database & Detail Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-3 py-4 pb-24 sm:px-5 sm:py-5 sm:pb-10">
        {activePatient ? (
          <PatientDetailView
            patient={activePatient}
            onBack={() => setSelectedId(null)}
            onUpdate={handleUpdatePatient}
            onEditFull={() => {
              setEditingPatient(activePatient)
              setFormOpen(true)
            }}
            onDelete={() => handleDeletePatient(activePatient.id)}
            onOpenImport={() => setImportOpen(true)}
            onOpenCalculators={() => setCalcOpen(true)}
            onNotifyUndo={showToast}
          />
        ) : (
          <PatientDatabaseTable
            patients={patients}
            filter={filter}
            onFilterChange={setFilter}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onSelectPatient={(id) => setSelectedId(id)}
            onUpdatePatient={handleUpdatePatient}
            onDeletePatient={handleDeletePatient}
            onTogglePriority={handleTogglePriority}
            onCreateNew={() => {
              setEditingPatient(null)
              setFormOpen(true)
            }}
            onClearDemoData={handleClearDemoData}
            onNotifyUndo={showToast}
          />
        )}
      </main>

      {/* Mobile One-Handed Bottom Navigation Bar */}
      <nav
        aria-label="Điều hướng nhanh trên điện thoại"
        className="glass-header fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/90 dark:border-slate-800/90 sm:hidden pb-safe"
      >
        <div className="grid grid-cols-5 items-center px-1 pt-1.5">
          <MobileNavItem
            active={!activePatient && filter !== 'due_today'}
            icon={<Table2 className="h-5 w-5" />}
            label="Bảng BN"
            onClick={() => {
              setSelectedId(null)
              if (filter === 'due_today') setFilter('all')
            }}
          />
          <MobileNavItem
            active={!activePatient && filter === 'due_today'}
            icon={<CalendarClock className="h-5 w-5" />}
            label="Hôm nay"
            onClick={() => {
              setSelectedId(null)
              setFilter('due_today')
            }}
          />
          <button
            type="button"
            onClick={() => {
              setEditingPatient(null)
              setFormOpen(true)
            }}
            className="flex flex-col items-center justify-center -mt-4 cursor-pointer"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-600 text-white shadow-lg shadow-sky-600/30 dark:bg-sky-500 dark:text-slate-950">
              <Plus className="h-6 w-6" />
            </span>
            <span className="mt-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-400">
              Thêm BN
            </span>
          </button>
          <MobileNavItem
            active={calcOpen}
            icon={<Calculator className="h-5 w-5" />}
            label="Tính nhanh"
            onClick={() => setCalcOpen(true)}
          />
          <MobileNavItem
            active={settingsOpen}
            icon={<Database className="h-5 w-5" />}
            label="Sao lưu"
            onClick={() => setSettingsOpen(true)}
          />
        </div>
      </nav>

      {/* Modals & Drawers */}
      <PatientFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        initialPatient={editingPatient}
        onSave={handleSavePatient}
        onRequestSmartImport={() => {
          setFormOpen(false)
          setImportOpen(true)
        }}
      />

      <SmartImportModal
        open={importOpen}
        onOpenChange={setImportOpen}
        onApply={handleApplyExtracted}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <CalculatorsDrawer
        open={calcOpen}
        onOpenChange={setCalcOpen}
        activePatient={activePatient}
      />

      <SettingsBackupModal
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        patients={patients}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onImportPatients={handleImportJson}
        onClearDemoData={handleClearDemoData}
        onRestoreDemoData={handleRestoreDemoData}
      />

      {/* Toast with Optional Undo Action */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-xl dark:bg-slate-100 dark:text-slate-900 sm:bottom-6"
        >
          <span>{toast.message}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                toast.undo?.()
                setToast(null)
              }}
              className="inline-flex items-center gap-1 rounded-full bg-sky-500 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-sky-400 dark:bg-sky-600 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Hoàn tác
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function MobileNavItem({
  active,
  icon,
  label,
  onClick,
}: {
  active?: boolean
  icon: React.ReactNode
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex flex-col items-center justify-center gap-0.5 py-1 cursor-pointer',
        active
          ? 'text-sky-600 dark:text-sky-400'
          : 'text-slate-600 dark:text-slate-400',
      )}
    >
      {icon}
      <span className="text-[10px] font-medium">{label}</span>
    </button>
  )
}
