import * as React from 'react'
import {
  CheckCircle2,
  FileImage,
  FileText,
  Loader2,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react'
import {
  extractClinicalDataFromText,
  type ExtractedClinicalData,
} from '@/lib/clinicalExtractor'
import { extractTextFromImage, extractTextFromPdf } from '@/lib/documentReader'
import { extractWithGemini } from '@/lib/geminiExtractor'
import { loadGeminiApiKey } from '@/lib/storage'
import { Button, FieldLabel, SheetModal, Textarea } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'

export interface ImportSelection {
  applyDemographics: boolean
  applyDiagnosis: boolean
  applyBiomarkers: boolean
  applyLabPanel: boolean
  applyTumorMarkers: boolean
  applyImaging: boolean
}

export function SmartImportModal({
  open,
  onOpenChange,
  onApply,
  onOpenSettings,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onApply: (data: ExtractedClinicalData, selection: ImportSelection) => void
  onOpenSettings: () => void
}) {
  const [mode, setMode] = React.useState<'local' | 'gemini'>('local')
  const [pastedText, setPastedText] = React.useState('')
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [progressText, setProgressText] = React.useState('')
  const [error, setError] = React.useState('')
  const [extracted, setExtracted] = React.useState<ExtractedClinicalData | null>(null)
  const [selection, setSelection] = React.useState<ImportSelection>({
    applyDemographics: true,
    applyDiagnosis: true,
    applyBiomarkers: true,
    applyLabPanel: true,
    applyTumorMarkers: true,
    applyImaging: true,
  })

  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const geminiKey = loadGeminiApiKey()

  React.useEffect(() => {
    if (!open) {
      setError('')
      setProgressText('')
    }
  }, [open])

  const handlePasteEvent = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items
    if (!items) return
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          setSelectedFile(file)
          setError('')
        }
      }
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (f) {
      setSelectedFile(f)
      setError('')
    }
  }

  const handleExtract = async () => {
    if (!selectedFile && !pastedText.trim()) {
      setError('Hãy chọn file PDF/ảnh hoặc dán nội dung kết quả xét nghiệm / GPB / CĐHA.')
      return
    }
    setLoading(true)
    setError('')
    setExtracted(null)

    try {
      if (mode === 'gemini') {
        const key = loadGeminiApiKey()
        if (!key) {
          setError('Bạn chưa cấu hình Gemini API Key. Hãy nhập key trong phần Cài đặt hoặc chuyển sang chế độ "Chạy trên máy (Miễn phí)".')
          setLoading(false)
          return
        }
        setProgressText('Gemini AI đang phân tích tài liệu y khoa...')
        const result = await extractWithGemini({
          apiKey: key,
          file: selectedFile ?? undefined,
          text: pastedText,
        })
        setExtracted(result)
      } else {
        let combinedText = pastedText.trim()
        if (selectedFile) {
          const isPdf =
            selectedFile.type === 'application/pdf' ||
            selectedFile.name.toLowerCase().endsWith('.pdf')
          const isImage = selectedFile.type.startsWith('image/')
          if (isPdf) {
            const pdfText = await extractTextFromPdf(selectedFile, (p) =>
              setProgressText(p.stage),
            )
            combinedText = [combinedText, pdfText].filter(Boolean).join('\n')
          } else if (isImage) {
            const ocrText = await extractTextFromImage(selectedFile, (p) =>
              setProgressText(p.stage),
            )
            combinedText = [combinedText, ocrText].filter(Boolean).join('\n')
          } else {
            const plain = await selectedFile.text()
            combinedText = [combinedText, plain].filter(Boolean).join('\n')
          }
        }
        if (!combinedText.trim()) {
          setError(
            'Không đọc được chữ từ file (có thể là PDF scan dạng ảnh). Hãy thử chụp ảnh/chuyển sang Gemini AI hoặc dán văn bản.',
          )
          setLoading(false)
          return
        }
        const parsed = extractClinicalDataFromText(combinedText, 'local-regex')
        setExtracted(parsed)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi khi trích xuất tài liệu.')
    } finally {
      setLoading(false)
      setProgressText('')
    }
  }

  const handleConfirmApply = () => {
    if (!extracted) return
    onApply(extracted, selection)
    setSelectedFile(null)
    setPastedText('')
    setExtracted(null)
    onOpenChange(false)
  }

  const hasDemographics = Boolean(
    extracted?.patientCode || extracted?.fullName || extracted?.birthYear || extracted?.gender,
  )
  const hasDiagnosis = Boolean(
    extracted?.primarySite ||
      extracted?.pathology ||
      extracted?.tnm ||
      extracted?.stage ||
      extracted?.ecog !== undefined,
  )
  const hasAnyExtracted =
    hasDemographics ||
    hasDiagnosis ||
    (extracted?.biomarkers.length ?? 0) > 0 ||
    Boolean(extracted?.labPanel) ||
    (extracted?.tumorMarkers.length ?? 0) > 0 ||
    Boolean(extracted?.imaging)

  return (
    <SheetModal
      open={open}
      onOpenChange={onOpenChange}
      title="Tự động đọc & điền từ File / Text"
      subtitle="Tải PDF, ảnh phiếu XN/GPB/CĐHA hoặc dán trực tiếp từ HIS/EMR — kiểm tra lại trước khi lưu"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4" onPaste={handlePasteEvent}>
        {/* Engine Selector */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMode('local')}
            className={cn(
              'flex items-start gap-2.5 rounded-xl border p-3 text-left transition-all cursor-pointer',
              mode === 'local'
                ? 'border-sky-500 bg-sky-50/70 dark:border-sky-400 dark:bg-sky-950/40'
                : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50',
            )}
          >
            <Wand2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Chạy trên máy (Miễn phí)
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                PDF + OCR + Regex Ung thư, không cần API key
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMode('gemini')}
            className={cn(
              'flex items-start gap-2.5 rounded-xl border p-3 text-left transition-all cursor-pointer',
              mode === 'gemini'
                ? 'border-violet-500 bg-violet-50/70 dark:border-violet-400 dark:bg-violet-950/40'
                : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50',
            )}
          >
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" />
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                Gemini AI Vision
                {geminiKey ? (
                  <span className="rounded bg-emerald-100 px-1.5 py-0.2 text-[10px] text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    Sẵn sàng
                  </span>
                ) : (
                  <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] text-slate-500 dark:bg-slate-800">
                    Chưa có key
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Đọc ảnh mờ, phiếu GPB & CĐHA phức tạp cực chuẩn
              </div>
            </div>
          </button>
        </div>

        {mode === 'gemini' && !geminiKey && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
            <span>Nhập Gemini API Key cá nhân (chỉ lưu trên trình duyệt) để bật chế độ AI.</span>
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                onOpenChange(false)
                onOpenSettings()
              }}
            >
              Cài đặt Key
            </Button>
          </div>
        )}

        {/* File Dropzone */}
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,image/*,.txt"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center transition-colors hover:border-sky-400 hover:bg-sky-50/40 dark:border-slate-700 dark:bg-slate-950/40 dark:hover:border-sky-500 cursor-pointer"
          >
            {selectedFile ? (
              <>
                {selectedFile.type.startsWith('image/') ? (
                  <FileImage className="h-6 w-6 text-sky-600 dark:text-sky-400" />
                ) : (
                  <FileText className="h-6 w-6 text-sky-600 dark:text-sky-400" />
                )}
                <div className="text-sm font-medium text-slate-800 dark:text-slate-100">
                  {selectedFile.name}
                </div>
                <div className="text-xs text-slate-500">
                  {(selectedFile.size / 1024).toFixed(0)} KB • Bấm để đổi file khác
                </div>
              </>
            ) : (
              <>
                <Upload className="h-6 w-6 text-slate-400" />
                <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Chọn file PDF / Ảnh chụp phiếu XN, GPB, CĐHA
                </div>
                <div className="text-xs text-slate-400">
                  Hoặc bấm Ctrl+V để dán trực tiếp ảnh chụp màn hình vào đây
                </div>
              </>
            )}
          </button>
        </div>

        {/* Paste Text Area */}
        <div>
          <FieldLabel hint="Có thể dán nhanh từ HIS/EMR">
            Hoặc dán văn bản kết quả lâm sàng / cận lâm sàng
          </FieldLabel>
          <Textarea
            rows={4}
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            placeholder="VD: Ngày 25/12/2026 | WBC: 3.2 G/L, NEUT%: 48%, Hb: 102 g/L, PLT: 158, Creatinine: 86, AST: 31, ALT: 28, CEA: 14.5 ng/mL, cT3N2M0 GĐ IIIA, EGFR: Exon 19 del (+), PD-L1: 30%"
          />
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          {selectedFile && (
            <Button variant="ghost" size="sm" onClick={() => setSelectedFile(null)}>
              Xóa file
            </Button>
          )}
          <Button onClick={handleExtract} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {progressText || 'Đang trích xuất...'}
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4" />
                Trích xuất dữ liệu
              </>
            )}
          </Button>
        </div>

        {/* Extracted Verification Preview */}
        {extracted && (
          <div className="space-y-3 rounded-2xl border border-sky-200 bg-sky-50/40 p-4 dark:border-sky-900/60 dark:bg-sky-950/20">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400" />
                Kiểm tra dữ liệu đã nhận diện
              </div>
              <span className="text-[11px] text-slate-500">
                {extracted.source === 'gemini-ai' ? 'Nguồn: Gemini AI' : 'Nguồn: Regex trên máy'}
              </span>
            </div>

            {!hasAnyExtracted ? (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Chưa nhận diện được trường chuẩn nào từ văn bản trên. Bạn có thể kiểm tra lại văn bản dán vào hoặc dùng chế độ Gemini AI cho ảnh chụp phức tạp.
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                {hasDemographics && (
                  <PreviewGroup
                    checked={selection.applyDemographics}
                    onChange={(v) => setSelection((s) => ({ ...s, applyDemographics: v }))}
                    title="Hành chính"
                  >
                    {[
                      extracted.fullName && `Tên: ${extracted.fullName}`,
                      extracted.patientCode && `Mã BN: ${extracted.patientCode}`,
                      extracted.birthYear && `NS: ${extracted.birthYear}`,
                      extracted.gender && `Giới: ${extracted.gender}`,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </PreviewGroup>
                )}

                {hasDiagnosis && (
                  <PreviewGroup
                    checked={selection.applyDiagnosis}
                    onChange={(v) => setSelection((s) => ({ ...s, applyDiagnosis: v }))}
                    title="Chẩn đoán & TNM"
                  >
                    {[
                      extracted.primarySite,
                      extracted.pathology && `GPB: ${extracted.pathology}`,
                      extracted.tnm && `TNM: ${extracted.tnm}`,
                      extracted.stage && `GĐ ${extracted.stage}`,
                      extracted.ecog !== undefined && `ECOG ${extracted.ecog}`,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </PreviewGroup>
                )}

                {extracted.biomarkers.length > 0 && (
                  <PreviewGroup
                    checked={selection.applyBiomarkers}
                    onChange={(v) => setSelection((s) => ({ ...s, applyBiomarkers: v }))}
                    title={`Dấu ấn sinh học (${extracted.biomarkers.length})`}
                  >
                    {extracted.biomarkers.map((b) => `${b.name}: ${b.value}`).join(' | ')}
                  </PreviewGroup>
                )}

                {extracted.labPanel && (
                  <PreviewGroup
                    checked={selection.applyLabPanel}
                    onChange={(v) => setSelection((s) => ({ ...s, applyLabPanel: v }))}
                    title={`Huyết học & Sinh hóa (${extracted.labPanel.date})`}
                  >
                    {[
                      extracted.labPanel.wbc !== undefined && `WBC ${extracted.labPanel.wbc}`,
                      extracted.labPanel.anc !== undefined && `ANC ${extracted.labPanel.anc}`,
                      extracted.labPanel.hb !== undefined && `Hb ${extracted.labPanel.hb}`,
                      extracted.labPanel.plt !== undefined && `PLT ${extracted.labPanel.plt}`,
                      extracted.labPanel.creatinine !== undefined && `Cr ${extracted.labPanel.creatinine}`,
                      extracted.labPanel.egfr !== undefined && `eGFR ${extracted.labPanel.egfr}`,
                      extracted.labPanel.ast !== undefined && `AST ${extracted.labPanel.ast}`,
                      extracted.labPanel.alt !== undefined && `ALT ${extracted.labPanel.alt}`,
                      extracted.labPanel.bilirubinTotal !== undefined && `Bili ${extracted.labPanel.bilirubinTotal}`,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </PreviewGroup>
                )}

                {extracted.tumorMarkers.length > 0 && (
                  <PreviewGroup
                    checked={selection.applyTumorMarkers}
                    onChange={(v) => setSelection((s) => ({ ...s, applyTumorMarkers: v }))}
                    title={`Tumor Markers (${extracted.tumorMarkers.length})`}
                  >
                    {extracted.tumorMarkers
                      .map((m) => `${m.name}: ${m.value} ${m.unit} (${m.date})`)
                      .join(' | ')}
                  </PreviewGroup>
                )}

                {extracted.imaging && (
                  <PreviewGroup
                    checked={selection.applyImaging}
                    onChange={(v) => setSelection((s) => ({ ...s, applyImaging: v }))}
                    title={`CĐHA (${extracted.imaging.modality} • ${extracted.imaging.date})`}
                  >
                    {extracted.imaging.summary}
                  </PreviewGroup>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="outline" size="sm" onClick={() => setExtracted(null)}>
                    Hủy kết quả
                  </Button>
                  <Button size="sm" onClick={handleConfirmApply}>
                    Áp dụng các mục đã chọn vào hồ sơ
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </SheetModal>
  )
}

function PreviewGroup({
  checked,
  onChange,
  title,
  children,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  title: string
  children: React.ReactNode
}) {
  return (
    <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900 cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 rounded accent-sky-600"
      />
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-slate-800 dark:text-slate-100">{title}</div>
        <div className="mt-0.5 text-slate-600 dark:text-slate-300 break-words leading-relaxed">
          {children}
        </div>
      </div>
    </label>
  )
}
