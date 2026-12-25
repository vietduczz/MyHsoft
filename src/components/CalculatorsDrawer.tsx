import * as React from 'react'
import { Calculator } from 'lucide-react'
import type { Gender, Patient } from '@/types/patient'
import {
  assessAnc,
  calculateBMI,
  calculateBSA,
  calculateCarboplatinDose,
  calculateCrCl,
  calculateOpioidOme,
  OPIOID_LIST,
  type OpioidDrugKey,
} from '@/lib/clinicalCalculators'
import { getPatientAge } from '@/lib/handoverSummary'
import { FieldLabel, Input, Select, SheetModal } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'

type CalcTab = 'bsa' | 'crcl' | 'anc' | 'opioid'

export function CalculatorsDrawer({
  open,
  onOpenChange,
  activePatient,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  activePatient?: Patient | null
}) {
  const [tab, setTab] = React.useState<CalcTab>('bsa')

  // Shared inputs auto-seeded from activePatient when opened
  const [weight, setWeight] = React.useState('58')
  const [height, setHeight] = React.useState('165')
  const [dosePerM2, setDosePerM2] = React.useState('175')

  const [age, setAge] = React.useState('60')
  const [gender, setGender] = React.useState<Gender>('Nam')
  const [creatinine, setCreatinine] = React.useState('88')
  const [crUnit, setCrUnit] = React.useState<'umol' | 'mgdl'>('umol')
  const [targetAuc, setTargetAuc] = React.useState('5')
  const [capGfr, setCapGfr] = React.useState(true)

  const [wbc, setWbc] = React.useState('3.2')
  const [neuPct, setNeuPct] = React.useState('45')

  const [opioid, setOpioid] = React.useState<OpioidDrugKey>('morphine_po')
  const [opioidDose, setOpioidDose] = React.useState('60')

  React.useEffect(() => {
    if (!open || !activePatient) return
    if (activePatient.weightKg) setWeight(String(activePatient.weightKg))
    if (activePatient.heightCm) setHeight(String(activePatient.heightCm))
    const ptAge = getPatientAge(activePatient.birthYear)
    if (ptAge !== null) setAge(String(ptAge))
    if (activePatient.gender) setGender(activePatient.gender)
    const latestLab = [...activePatient.labs].sort((a, b) => b.date.localeCompare(a.date))[0]
    if (latestLab?.creatinine) {
      setCreatinine(String(latestLab.creatinine))
      setCrUnit(latestLab.creatinine < 15 ? 'mgdl' : 'umol')
    }
    if (latestLab?.wbc !== undefined) setWbc(String(latestLab.wbc))
    if (latestLab?.neutrophilPct !== undefined) setNeuPct(String(latestLab.neutrophilPct))
  }, [open, activePatient])

  const bsa = calculateBSA(Number(weight), Number(height))
  const bmi = calculateBMI(Number(weight), Number(height))
  const totalChemoDose =
    bsa && Number(dosePerM2) > 0 ? Math.round(bsa * Number(dosePerM2)) : null

  const crcl = calculateCrCl({
    age: Number(age),
    weightKg: Number(weight),
    creatinine: Number(creatinine),
    unit: crUnit,
    gender,
  })
  const carbo =
    crcl !== null
      ? calculateCarboplatinDose({
          targetAuc: Number(targetAuc),
          gfr: crcl,
          capGfr,
        })
      : null

  const ancResult = assessAnc({ wbc: Number(wbc), neutrophilPct: Number(neuPct) })
  const omeResult = calculateOpioidOme(opioid, Number(opioidDose))
  const selectedOpioid = OPIOID_LIST.find((o) => o.key === opioid)

  return (
    <SheetModal
      open={open}
      onOpenChange={onOpenChange}
      title="Bộ tính nhanh Lâm sàng Ung thư"
      subtitle={
        activePatient
          ? `Đang tự điền chỉ số từ hồ sơ: ${activePatient.fullName}`
          : 'BSA (Mosteller) • CrCl & Carboplatin AUC • ANC (CTCAE) • Morphine OME'
      }
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4">
        {/* Tabs */}
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
          {(
            [
              { key: 'bsa', label: 'BSA / Liều' },
              { key: 'crcl', label: 'CrCl / AUC' },
              { key: 'anc', label: 'ANC CTCAE' },
              { key: 'opioid', label: 'Morphine' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                'rounded-lg px-2 py-2 text-xs font-medium transition-colors cursor-pointer',
                tab === item.key
                  ? 'bg-white text-sky-700 shadow-2xs dark:bg-slate-900 dark:text-sky-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* BSA & Chemo Dose */}
        {tab === 'bsa' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>Cân nặng (kg)</FieldLabel>
                <Input
                  type="number"
                  step="0.5"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>Chiều cao (cm)</FieldLabel>
                <Input
                  type="number"
                  step="1"
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                />
              </div>
            </div>

            <div>
              <FieldLabel hint="Tùy chọn để tính nhanh tổng liều">
                Liều phác đồ theo diện tích da (mg/m²)
              </FieldLabel>
              <Input
                type="number"
                value={dosePerM2}
                onChange={(e) => setDosePerM2(e.target.value)}
                placeholder="VD: Paclitaxel 175, Pemetrexed 500..."
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <ResultBox
                label="BSA (Mosteller)"
                value={bsa !== null ? `${bsa}` : '—'}
                unit="m²"
                accent="sky"
              />
              <ResultBox label="BMI" value={bmi !== null ? `${bmi}` : '—'} unit="kg/m²" />
              <ResultBox
                label="Tổng liều dự kiến"
                value={totalChemoDose !== null ? `${totalChemoDose}` : '—'}
                unit="mg"
                accent="violet"
              />
            </div>
          </div>
        )}

        {/* CrCl & Carboplatin Calvert */}
        {tab === 'crcl' && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <FieldLabel>Tuổi</FieldLabel>
                <Input type="number" value={age} onChange={(e) => setAge(e.target.value)} />
              </div>
              <div>
                <FieldLabel>Cân nặng (kg)</FieldLabel>
                <Input
                  type="number"
                  step="0.5"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>Giới tính</FieldLabel>
                <Select value={gender} onChange={(e) => setGender(e.target.value as Gender)}>
                  <option value="Nam">Nam</option>
                  <option value="Nữ">Nữ (×0.85)</option>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <FieldLabel>Creatinine huyết thanh</FieldLabel>
                <Input
                  type="number"
                  step="0.1"
                  value={creatinine}
                  onChange={(e) => setCreatinine(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>Đơn vị</FieldLabel>
                <Select
                  value={crUnit}
                  onChange={(e) => setCrUnit(e.target.value as 'umol' | 'mgdl')}
                >
                  <option value="umol">µmol/L (VN)</option>
                  <option value="mgdl">mg/dL</option>
                </Select>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/60">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Target AUC:
                </span>
                {['4', '5', '6'].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setTargetAuc(v)}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer',
                      targetAuc === v
                        ? 'bg-sky-600 text-white'
                        : 'bg-white text-slate-700 border border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700',
                    )}
                  >
                    AUC {v}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={capGfr}
                  onChange={(e) => setCapGfr(e.target.checked)}
                  className="accent-sky-600"
                />
                Trần GFR 125
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <ResultBox
                label="CrCl (Cockcroft-Gault)"
                value={crcl !== null ? `${crcl}` : '—'}
                unit="mL/phút"
                accent="sky"
              />
              <ResultBox
                label={`Carboplatin AUC ${targetAuc}`}
                value={carbo ? `${carbo.doseMg}` : '—'}
                unit="mg"
                accent="violet"
                note={
                  carbo?.capped
                    ? 'Đã giới hạn GFR tối đa 125 mL/phút theo FDA/NCCN'
                    : 'Công thức Calvert: AUC × (GFR + 25)'
                }
              />
            </div>
          </div>
        )}

        {/* ANC & CTCAE */}
        {tab === 'anc' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>WBC — Bạch cầu (G/L)</FieldLabel>
                <Input
                  type="number"
                  step="0.1"
                  value={wbc}
                  onChange={(e) => setWbc(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>% Neutrophil (%)</FieldLabel>
                <Input
                  type="number"
                  step="1"
                  value={neuPct}
                  onChange={(e) => setNeuPct(e.target.value)}
                />
              </div>
            </div>

            {ancResult && (
              <div
                className={cn(
                  'rounded-xl border p-4',
                  ancResult.severity === 'danger'
                    ? 'border-rose-200 bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/40'
                    : ancResult.severity === 'warning'
                      ? 'border-amber-200 bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/40'
                      : 'border-emerald-200 bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/40',
                )}
              >
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    ANC (Bạch cầu trung tính tuyệt đối)
                  </span>
                  <span className="font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
                    {ancResult.anc} <span className="text-xs font-normal">G/L</span>
                  </span>
                </div>
                <div className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {ancResult.label}
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {ancResult.guidance}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Opioid / Morphine OME */}
        {tab === 'opioid' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel>Thuốc giảm đau hiện tại</FieldLabel>
                <Select
                  value={opioid}
                  onChange={(e) => setOpioid(e.target.value as OpioidDrugKey)}
                >
                  {OPIOID_LIST.map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel>
                  Tổng liều ({selectedOpioid?.unit ?? 'mg/ngày'})
                </FieldLabel>
                <Input
                  type="number"
                  step="5"
                  value={opioidDose}
                  onChange={(e) => setOpioidDose(e.target.value)}
                />
              </div>
            </div>

            {omeResult && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <ResultBox
                  label="Morphine uống (OME)"
                  value={`${omeResult.omeMgPerDay}`}
                  unit="mg/ngày"
                  accent="sky"
                />
                <ResultBox
                  label="Morphine IV/SC (3:1)"
                  value={`${omeResult.ivMorphineMgPerDay}`}
                  unit="mg/ngày"
                  accent="violet"
                />
                <ResultBox
                  label="Liều đột xuất (10–15%)"
                  value={`${omeResult.rescuePoMin}–${omeResult.rescuePoMax}`}
                  unit="mg PO/lần"
                />
              </div>
            )}
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Lưu ý lâm sàng: Khi xoay vòng opioid (opioid rotation), cân nhắc giảm 25–50% liều quy đổi do dung nạp chéo không hoàn toàn.
            </p>
          </div>
        )}

        <div className="flex items-center gap-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-400 dark:border-slate-800">
          <Calculator className="h-3.5 w-3.5 shrink-0" />
          Công cụ hỗ trợ tham khảo nhanh — luôn đối chiếu y lệnh và phác đồ bệnh viện.
        </div>
      </div>
    </SheetModal>
  )
}

function ResultBox({
  label,
  value,
  unit,
  accent,
  note,
}: {
  label: string
  value: string
  unit: string
  accent?: 'sky' | 'violet'
  note?: string
}) {
  return (
    <div
      className={cn(
        'rounded-xl border p-3',
        accent === 'sky'
          ? 'border-sky-200 bg-sky-50/60 dark:border-sky-900/60 dark:bg-sky-950/30'
          : accent === 'violet'
            ? 'border-violet-200 bg-violet-50/60 dark:border-violet-900/60 dark:bg-violet-950/30'
            : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50',
      )}
    >
      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="font-mono-num text-xl font-bold text-slate-900 dark:text-white">
          {value}
        </span>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">{unit}</span>
      </div>
      {note && <div className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">{note}</div>}
    </div>
  )
}
