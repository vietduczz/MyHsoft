import * as React from 'react'
import {
  Check,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Moon,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react'
import type { Patient } from '@/types/patient'
import {
  exportPatientsToCsv,
  exportPatientsToJson,
  loadGeminiApiKey,
  parseImportedJson,
  saveGeminiApiKey,
  triggerDownload,
} from '@/lib/storage'
import { getTodayIso } from '@/lib/handoverSummary'
import { Button, FieldLabel, Input, SheetModal } from '@/components/ui/primitives'

export function SettingsBackupModal({
  open,
  onOpenChange,
  patients,
  theme,
  onToggleTheme,
  onImportPatients,
  onClearDemoData,
  onRestoreDemoData,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  patients: Patient[]
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  onImportPatients: (incoming: Patient[], mode: 'merge' | 'replace') => void
  onClearDemoData: () => void
  onRestoreDemoData: () => void
}) {
  const [apiKey, setApiKey] = React.useState('')
  const [showKey, setShowKey] = React.useState(false)
  const [keySaved, setKeySaved] = React.useState(false)
  const [importMode, setImportMode] = React.useState<'merge' | 'replace'>('merge')
  const [statusMsg, setStatusMsg] = React.useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  )
  const fileRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    if (open) {
      setApiKey(loadGeminiApiKey())
      setStatusMsg(null)
    }
  }, [open])

  const handleSaveKey = () => {
    saveGeminiApiKey(apiKey)
    setKeySaved(true)
    setTimeout(() => setKeySaved(false), 1800)
  }

  const handleExportJson = () => {
    const content = exportPatientsToJson(patients)
    triggerDownload(content, `myhsoft-backup-${getTodayIso()}.json`, 'application/json')
    setStatusMsg({ type: 'ok', text: `Đã xuất ${patients.length} hồ sơ ra file JSON.` })
  }

  const handleExportCsv = () => {
    const content = exportPatientsToCsv(patients)
    triggerDownload(content, `myhsoft-benh-nhan-${getTodayIso()}.csv`, 'text/csv;charset=utf-8;')
    setStatusMsg({
      type: 'ok',
      text: `Đã xuất ${patients.length} hồ sơ ra file CSV (mở trực tiếp bằng Excel tiếng Việt).`,
    })
  }

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const parsed = parseImportedJson(text)
      onImportPatients(parsed, importMode)
      setStatusMsg({
        type: 'ok',
        text: `Đã nhập thành công ${parsed.length} hồ sơ (${importMode === 'merge' ? 'gộp vào danh sách' : 'thay thế toàn bộ'}).`,
      })
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'File JSON không hợp lệ.',
      })
    } finally {
      e.target.value = ''
    }
  }

  const hasDemoPatients = patients.some((p) => p.id.startsWith('pt_demo_'))

  return (
    <SheetModal
      open={open}
      onOpenChange={onOpenChange}
      title="Sao lưu dữ liệu & Cài đặt"
      subtitle="Dữ liệu lưu trực tiếp trên trình duyệt (Local-first) — nên xuất JSON định kỳ"
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-5">
        {/* Theme */}
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 dark:border-slate-800 dark:bg-slate-800/40">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Giao diện sáng / tối
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Dark Mode dịu mắt khi đi buồng / trực đêm
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={onToggleTheme}>
            {theme === 'dark' ? (
              <>
                <Sun className="h-4 w-4 text-amber-400" />
                Chế độ Sáng
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 text-sky-600" />
                Chế độ Tối
              </>
            )}
          </Button>
        </div>

        {/* Backup & Restore */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Database className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            Sao lưu & Khôi phục ({patients.length} hồ sơ)
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="primary" size="sm" onClick={handleExportJson}>
              <Download className="h-4 w-4" />
              Xuất Backup JSON
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportCsv}>
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              Xuất bảng CSV (Excel)
            </Button>
          </div>

          <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Nhập dữ liệu từ file JSON backup
              </span>
              <div className="flex items-center gap-2 text-xs">
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="radio"
                    name="importMode"
                    checked={importMode === 'merge'}
                    onChange={() => setImportMode('merge')}
                    className="accent-sky-600"
                  />
                  Gộp thêm
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="radio"
                    name="importMode"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                    className="accent-sky-600"
                  />
                  Thay thế tất cả
                </label>
              </div>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              onClick={() => fileRef.current?.click()}
            >
              <Upload className="h-4 w-4" />
              Chọn file JSON để nhập
            </Button>
          </div>

          {statusMsg && (
            <div
              className={`rounded-lg px-3 py-2 text-xs ${
                statusMsg.type === 'ok'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
              }`}
            >
              {statusMsg.text}
            </div>
          )}
        </div>

        {/* Optional Gemini API Key */}
        <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <KeyRound className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            Gemini API Key (Tùy chọn cho AI đọc phiếu ảnh/PDF)
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Chỉ lưu cục bộ trong trình duyệt máy bạn (không gửi đi đâu ngoài Google Gemini API khi bạn bấm trích xuất AI). Bỏ trống nếu chỉ dùng bộ đọc Regex miễn phí.
          </p>
          <FieldLabel>API Key cá nhân</FieldLabel>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="AIza..."
                className="pr-9 font-mono-num text-xs"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                aria-label="Ẩn/Hiện API Key"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <Button size="sm" onClick={handleSaveKey}>
              {keySaved ? <Check className="h-4 w-4" /> : 'Lưu'}
            </Button>
          </div>
        </div>

        {/* Demo Data Management */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Quản lý 3 ca bệnh ung thư mẫu:
          </span>
          <div className="flex gap-2">
            {hasDemoPatients ? (
              <Button variant="outline" size="xs" onClick={onClearDemoData}>
                <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                Xóa dữ liệu mẫu
              </Button>
            ) : (
              <Button variant="outline" size="xs" onClick={onRestoreDemoData}>
                <RotateCcw className="h-3.5 w-3.5" />
                Nạp lại dữ liệu mẫu
              </Button>
            )}
          </div>
        </div>
      </div>
    </SheetModal>
  )
}
