import * as React from 'react'
import { FileUp } from 'lucide-react'
import {
  LINE_OF_THERAPY_OPTIONS,
  PATIENT_STATUS_LIST,
  STAGE_OPTIONS,
  type Gender,
  type Patient,
  type PatientStatus,
  type PriorityLevel,
  type TnmType,
} from '@/types/patient'
import { createId } from '@/lib/storage'
import {
  Button,
  FieldLabel,
  Input,
  Select,
  SheetModal,
  Textarea,
} from '@/components/ui/primitives'

export function PatientFormModal({
  open,
  onOpenChange,
  initialPatient,
  onSave,
  onRequestSmartImport,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialPatient?: Patient | null
  onSave: (patient: Patient) => void
  onRequestSmartImport?: () => void
}) {
  const isEditing = Boolean(initialPatient?.id)

  const [fullName, setFullName] = React.useState('')
  const [patientCode, setPatientCode] = React.useState('')
  const [birthYear, setBirthYear] = React.useState('')
  const [gender, setGender] = React.useState<Gender | ''>('')
  const [location, setLocation] = React.useState('')
  const [status, setStatus] = React.useState<PatientStatus>('inpatient')
  const [priority, setPriority] = React.useState<PriorityLevel>('normal')
  const [weightKg, setWeightKg] = React.useState('')
  const [heightCm, setHeightCm] = React.useState('')

  const [primarySite, setPrimarySite] = React.useState('')
  const [pathology, setPathology] = React.useState('')
  const [histologicGrade, setHistologicGrade] = React.useState('')
  const [tnmType, setTnmType] = React.useState<TnmType | ''>('cTNM')
  const [tnm, setTnm] = React.useState('')
  const [stage, setStage] = React.useState('')
  const [lineOfTherapy, setLineOfTherapy] = React.useState('')
  const [ecog, setEcog] = React.useState('')
  const [kps, setKps] = React.useState('')
  const [comorbidities, setComorbidities] = React.useState('')
  const [allergies, setAllergies] = React.useState('')
  const [pinnedRoundNote, setPinnedRoundNote] = React.useState('')

  React.useEffect(() => {
    if (!open) return
    if (initialPatient) {
      setFullName(initialPatient.fullName ?? '')
      setPatientCode(initialPatient.patientCode ?? '')
      setBirthYear(initialPatient.birthYear ? String(initialPatient.birthYear) : '')
      setGender(initialPatient.gender ?? '')
      setLocation(initialPatient.location ?? '')
      setStatus(initialPatient.status)
      setPriority(initialPatient.priority)
      setWeightKg(initialPatient.weightKg ? String(initialPatient.weightKg) : '')
      setHeightCm(initialPatient.heightCm ? String(initialPatient.heightCm) : '')

      setPrimarySite(initialPatient.diagnosis.primarySite ?? '')
      setPathology(initialPatient.diagnosis.pathology ?? '')
      setHistologicGrade(initialPatient.diagnosis.histologicGrade ?? '')
      setTnmType(initialPatient.diagnosis.tnmType ?? 'cTNM')
      setTnm(initialPatient.diagnosis.tnm ?? '')
      setStage(initialPatient.diagnosis.stage ?? '')
      setLineOfTherapy(initialPatient.diagnosis.lineOfTherapy ?? '')
      setEcog(
        initialPatient.diagnosis.ecog !== undefined
          ? String(initialPatient.diagnosis.ecog)
          : '',
      )
      setKps(
        initialPatient.diagnosis.kps !== undefined
          ? String(initialPatient.diagnosis.kps)
          : '',
      )
      setComorbidities(initialPatient.diagnosis.comorbidities ?? '')
      setAllergies(initialPatient.diagnosis.allergies ?? '')
      setPinnedRoundNote(initialPatient.pinnedRoundNote ?? '')
    } else {
      setFullName('')
      setPatientCode('')
      setBirthYear('')
      setGender('')
      setLocation('')
      setStatus('inpatient')
      setPriority('normal')
      setWeightKg('')
      setHeightCm('')
      setPrimarySite('')
      setPathology('')
      setHistologicGrade('')
      setTnmType('cTNM')
      setTnm('')
      setStage('')
      setLineOfTherapy('')
      setEcog('')
      setKps('')
      setComorbidities('')
      setAllergies('')
      setPinnedRoundNote('')
    }
  }, [open, initialPatient])

  const parseNum = (v: string): number | undefined => {
    if (!v.trim()) return undefined
    const n = Number(v.replace(',', '.'))
    return Number.isFinite(n) ? n : undefined
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!fullName.trim() && !patientCode.trim()) return

    const now = new Date().toISOString()
    const ecogNum = parseNum(ecog)

    const saved: Patient = {
      id: initialPatient?.id || createId('pt'),
      patientCode: patientCode.trim(),
      fullName: fullName.trim() || patientCode.trim(),
      birthYear: parseNum(birthYear),
      gender: (gender || undefined) as Gender | undefined,
      location: location.trim() || undefined,
      status,
      priority,
      weightKg: parseNum(weightKg),
      heightCm: parseNum(heightCm),
      admissionDate: initialPatient?.admissionDate,
      phone: initialPatient?.phone,
      diagnosis: {
        primarySite: primarySite.trim() || undefined,
        pathology: pathology.trim() || undefined,
        histologicGrade: histologicGrade.trim() || undefined,
        tnmType: (tnmType || undefined) as TnmType | undefined,
        tnm: tnm.trim() || undefined,
        stage: stage || undefined,
        lineOfTherapy: lineOfTherapy || undefined,
        biomarkers: initialPatient?.diagnosis.biomarkers ?? [],
        ecog:
          ecogNum !== undefined && ecogNum >= 0 && ecogNum <= 4
            ? (ecogNum as 0 | 1 | 2 | 3 | 4)
            : undefined,
        kps: parseNum(kps),
        comorbidities: comorbidities.trim() || undefined,
        allergies: allergies.trim() || undefined,
      },
      treatments: initialPatient?.treatments ?? [],
      treatmentFreeNote: initialPatient?.treatmentFreeNote ?? '',
      tumorMarkers: initialPatient?.tumorMarkers ?? [],
      labs: initialPatient?.labs ?? [],
      otherLabsNote: initialPatient?.otherLabsNote ?? '',
      imaging: initialPatient?.imaging ?? [],
      pinnedRoundNote: pinnedRoundNote.trim() || undefined,
      pinnedRoundNoteUpdatedAt: pinnedRoundNote.trim() ? now : initialPatient?.pinnedRoundNoteUpdatedAt,
      activeIssues: initialPatient?.activeIssues ?? [],
      activeIssuesFreeNote: initialPatient?.activeIssuesFreeNote ?? '',
      planItems: initialPatient?.planItems ?? [],
      createdAt: initialPatient?.createdAt || now,
      updatedAt: now,
    }

    onSave(saved)
    onOpenChange(false)
  }

  return (
    <SheetModal
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? 'Chỉnh sửa hồ sơ bệnh nhân' : 'Thêm bệnh nhân mới'}
      subtitle="Có thể bỏ trống các mục chưa có — chỉ cần Tên/Viết tắt hoặc Mã BN để lưu ngay"
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {!isEditing && onRequestSmartImport && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2.5 dark:border-sky-900/60 dark:bg-sky-950/30">
            <span className="text-xs text-sky-900 dark:text-sky-200">
              Có sẵn phiếu xét nghiệm, GPB hoặc ảnh chụp? Tự động trích xuất để điền nhanh.
            </span>
            <Button
              variant="outline"
              size="xs"
              onClick={onRequestSmartImport}
              className="shrink-0"
            >
              <FileUp className="h-3.5 w-3.5 text-sky-600" />
              Đọc từ File
            </Button>
          </div>
        )}

        {/* Group 1: Administrative */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            1. Hành chính & Phân loại
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel hint="Có thể dùng viết tắt để bảo mật">
                Tên bệnh nhân *
              </FieldLabel>
              <Input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="VD: N.V.A hoặc Nguyễn Văn A"
                required={!patientCode.trim()}
              />
            </div>
            <div>
              <FieldLabel>Mã BN / Mã hồ sơ</FieldLabel>
              <Input
                value={patientCode}
                onChange={(e) => setPatientCode(e.target.value)}
                placeholder="VD: UT-2026-0199"
                className="font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <FieldLabel>Năm sinh</FieldLabel>
              <Input
                type="number"
                min="1900"
                max="2030"
                value={birthYear}
                onChange={(e) => setBirthYear(e.target.value)}
                placeholder="VD: 1965"
              />
            </div>
            <div>
              <FieldLabel>Giới tính</FieldLabel>
              <Select value={gender} onChange={(e) => setGender(e.target.value as Gender | '')}>
                <option value="">Chưa rõ</option>
                <option value="Nam">Nam</option>
                <option value="Nữ">Nữ</option>
                <option value="Khác">Khác</option>
              </Select>
            </div>
            <div>
              <FieldLabel>Cân nặng (kg)</FieldLabel>
              <Input
                type="number"
                step="0.5"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="Tính BSA"
              />
            </div>
            <div>
              <FieldLabel>Chiều cao (cm)</FieldLabel>
              <Input
                type="number"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                placeholder="Tính BSA"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <FieldLabel>Khoa / Phòng / Giường</FieldLabel>
              <Input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="VD: Nội 2 • P.402 • G.05 / Ngoại trú"
              />
            </div>
            <div>
              <FieldLabel>Trạng thái điều trị</FieldLabel>
              <Select value={status} onChange={(e) => setStatus(e.target.value as PatientStatus)}>
                {PATIENT_STATUS_LIST.map((st) => (
                  <option key={st.value} value={st.value}>
                    {st.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel>Mức ưu tiên hôm nay</FieldLabel>
              <Select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
              >
                <option value="normal">Bình thường</option>
                <option value="starred">⭐ Gắn sao theo dõi</option>
                <option value="urgent">🚩 Cờ đỏ cần lưu ý hôm nay</option>
              </Select>
            </div>
          </div>
        </section>

        {/* Group 2: Oncology Diagnosis */}
        <section className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            2. Chẩn đoán chuyên khoa Ung thư
          </h3>
          <div>
            <FieldLabel>Chẩn đoán chính (Vị trí nguyên phát)</FieldLabel>
            <Input
              value={primarySite}
              onChange={(e) => setPrimarySite(e.target.value)}
              placeholder="VD: Ung thư phổi không tế bào nhỏ thùy trên phổi phải"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel>Giải phẫu bệnh</FieldLabel>
              <Input
                value={pathology}
                onChange={(e) => setPathology(e.target.value)}
                placeholder="VD: Ung thư biểu mô tuyến"
              />
            </div>
            <div>
              <FieldLabel>Độ mô học</FieldLabel>
              <Input
                value={histologicGrade}
                onChange={(e) => setHistologicGrade(e.target.value)}
                placeholder="VD: G2 - Biệt hóa vừa"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <FieldLabel>Loại TNM</FieldLabel>
              <Select value={tnmType} onChange={(e) => setTnmType(e.target.value as TnmType | '')}>
                <option value="cTNM">cTNM</option>
                <option value="pTNM">pTNM</option>
                <option value="ypTNM">ypTNM</option>
              </Select>
            </div>
            <div>
              <FieldLabel>Phân độ TNM</FieldLabel>
              <Input
                value={tnm}
                onChange={(e) => setTnm(e.target.value)}
                placeholder="VD: cT3N2M0"
                className="font-mono-num"
              />
            </div>
            <div>
              <FieldLabel>Giai đoạn</FieldLabel>
              <Select value={stage} onChange={(e) => setStage(e.target.value)}>
                <option value="">Chọn...</option>
                {STAGE_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    Giai đoạn {s}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel>Dòng điều trị</FieldLabel>
              <Select value={lineOfTherapy} onChange={(e) => setLineOfTherapy(e.target.value)}>
                <option value="">Chọn...</option>
                {LINE_OF_THERAPY_OPTIONS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <FieldLabel>ECOG PS</FieldLabel>
              <Select value={ecog} onChange={(e) => setEcog(e.target.value)}>
                <option value="">Chưa rõ</option>
                <option value="0">0 — Sinh hoạt bình thường</option>
                <option value="1">1 — Hạn chế gắng sức</option>
                <option value="2">2 — Tự chăm sóc, &gt;50% thức</option>
                <option value="3">3 — Nằm/ngồi &gt;50% thời gian</option>
                <option value="4">4 — Nằm liệt giường</option>
              </Select>
            </div>
            <div>
              <FieldLabel>KPS (%)</FieldLabel>
              <Input
                type="number"
                min="0"
                max="100"
                step="10"
                value={kps}
                onChange={(e) => setKps(e.target.value)}
                placeholder="0–100"
              />
            </div>
            <div className="col-span-2">
              <FieldLabel>Tiền sử dị ứng (cảnh báo đỏ)</FieldLabel>
              <Input
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                placeholder="VD: Dị ứng thuốc cản quang Iod, Paclitaxel..."
              />
            </div>
          </div>

          <div>
            <FieldLabel>Bệnh nền quan trọng</FieldLabel>
            <Input
              value={comorbidities}
              onChange={(e) => setComorbidities(e.target.value)}
              placeholder="VD: THA, ĐTĐ type 2, Suy thận mạn, Viêm gan B..."
            />
          </div>
        </section>

        {/* Group 3: Initial Round Note */}
        <section className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <FieldLabel>Ghi chú đi buồng ghim đầu hồ sơ</FieldLabel>
          <Textarea
            rows={2}
            value={pinnedRoundNote}
            onChange={(e) => setPinnedRoundNote(e.target.value)}
            placeholder="Ghi chú nhanh cần lưu ý khi đi buồng hoặc giao ban..."
          />
        </section>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button type="submit">
            {isEditing ? 'Lưu thay đổi' : 'Tạo hồ sơ bệnh nhân'}
          </Button>
        </div>
      </form>
    </SheetModal>
  )
}
