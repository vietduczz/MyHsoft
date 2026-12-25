import { PATIENT_STATUS_MAP, type Patient, type TreatmentEvent } from '@/types/patient'
import { calculateBSA } from './clinicalCalculators'

export function getPatientAge(birthYear?: number): number | null {
  if (!birthYear || !Number.isFinite(birthYear)) return null
  const currentYear = new Date().getFullYear()
  const age = currentYear - birthYear
  return age >= 0 && age <= 130 ? age : null
}

export function formatShortDate(isoDate?: string): string {
  if (!isoDate) return ''
  const parts = isoDate.slice(0, 10).split('-')
  if (parts.length !== 3) return isoDate
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

export function getTodayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function compareDueDate(dueDate?: string): 'overdue' | 'today' | 'upcoming' | 'none' {
  if (!dueDate) return 'none'
  const today = getTodayIso()
  const normalized = dueDate.slice(0, 10)
  if (normalized < today) return 'overdue'
  if (normalized === today) return 'today'
  return 'upcoming'
}

export function formatTreatmentOneLine(t: TreatmentEvent): string {
  if (t.modality === 'surgery') {
    const bits = [
      t.date ? formatShortDate(t.date) : null,
      `PT: ${t.procedure}`,
      t.margin ? `(${t.margin})` : null,
      t.lymphNodes ? `Hạch: ${t.lymphNodes}` : null,
    ].filter(Boolean)
    return bits.join(' • ')
  }
  if (t.modality === 'systemic') {
    const cycle =
      t.cyclesCompleted !== undefined && t.cyclesPlanned !== undefined
        ? `C${t.cyclesCompleted}/${t.cyclesPlanned}`
        : t.cyclesCompleted !== undefined
          ? `${t.cyclesCompleted} CK`
          : null
    const bits = [
      `HC: ${t.regimen}`,
      cycle,
      t.response ? `Đáp ứng: ${t.response}` : null,
      t.lastCycleDate ? `Gần nhất ${formatShortDate(t.lastCycleDate)}` : null,
    ].filter(Boolean)
    return bits.join(' • ')
  }
  if (t.modality === 'medical') {
    const bits = [
      t.date ? formatShortDate(t.date) : null,
      `Nội khoa: ${t.title}`,
      t.details?.trim() || null,
    ].filter(Boolean)
    return bits.join(' • ')
  }
  const dose =
    t.totalDoseGy !== undefined
      ? `${t.totalDoseGy} Gy${t.fractionsPlanned ? `/${t.fractionsPlanned} fx` : ''}`
      : null
  const prog =
    t.fractionsCompleted !== undefined && t.fractionsPlanned !== undefined
      ? `Đã xạ ${t.fractionsCompleted}/${t.fractionsPlanned} buổi`
      : null
  const bits = [
    `XT${t.technique ? ` (${t.technique})` : ''}: ${t.targetRegion}`,
    dose,
    prog,
  ].filter(Boolean)
  return bits.join(' • ')
}

/**
 * Generates a concise clinical handover / tumor board summary ready for 1-tap clipboard copy.
 */
export function generateHandoverSummary(
  patient: Patient,
  mode: 'brief' | 'tumor-board' = 'brief',
): string {
  const lines: string[] = []
  const age = getPatientAge(patient.birthYear)
  const statusLabel = PATIENT_STATUS_MAP[patient.status]?.label ?? patient.status
  const bsa =
    patient.weightKg && patient.heightCm
      ? calculateBSA(patient.weightKg, patient.heightCm)
      : null

  // Line 1: Identity
  const idParts = [
    patient.fullName || 'Chưa rõ tên',
    patient.patientCode ? `(${patient.patientCode})` : null,
    [age !== null ? `${age}T` : null, patient.gender].filter(Boolean).join('/'),
    patient.location,
    `[${statusLabel}]`,
  ].filter(Boolean)
  lines.push(`BN: ${idParts.join(' • ')}`)

  // Line 2: Diagnosis + TNM + Biomarkers + ECOG
  const dx = patient.diagnosis
  const dxParts = [
    dx.primarySite,
    dx.pathology,
    dx.histologicGrade,
    dx.tnm ? `${dx.tnmType ? `${dx.tnmType}: ` : ''}${dx.tnm}` : null,
    dx.stage ? `GĐ ${dx.stage}` : null,
    dx.lineOfTherapy ? `(${dx.lineOfTherapy})` : null,
  ].filter(Boolean)
  if (dxParts.length > 0) {
    lines.push(`CĐ: ${dxParts.join(' — ')}`)
  }

  if (dx.biomarkers.length > 0) {
    const bio = dx.biomarkers.map((b) => `${b.name}: ${b.value}`).join(' | ')
    lines.push(`SHPT/HMMD: ${bio}`)
  }

  const psParts = [
    dx.ecog !== undefined ? `ECOG ${dx.ecog}` : null,
    dx.kps !== undefined ? `KPS ${dx.kps}%` : null,
    patient.weightKg ? `CN ${patient.weightKg}kg` : null,
    bsa ? `BSA ${bsa} m²` : null,
    dx.comorbidities ? `Bệnh nền: ${dx.comorbidities}` : null,
    dx.allergies ? `⚠ Dị ứng: ${dx.allergies}` : null,
  ].filter(Boolean)
  if (psParts.length > 0) {
    lines.push(`Toàn trạng: ${psParts.join(' • ')}`)
  }

  // Treatments
  if (patient.treatments.length > 0 || patient.treatmentFreeNote?.trim()) {
    if (mode === 'brief') {
      const latest = patient.treatments.slice(-2).map(formatTreatmentOneLine)
      if (patient.treatmentFreeNote?.trim()) latest.push(patient.treatmentFreeNote.trim())
      lines.push(`Điều trị: ${latest.join(' ; ')}`)
    } else {
      lines.push('Quá trình điều trị:')
      for (const t of patient.treatments) {
        lines.push(`  - ${formatTreatmentOneLine(t)}${t.notes ? ` (${t.notes})` : ''}`)
      }
      if (patient.treatmentFreeNote?.trim()) {
        lines.push(`  - Ghi chú ĐT: ${patient.treatmentFreeNote.trim()}`)
      }
    }
  }

  // Latest Labs & Tumor Markers
  const sortedLabs = [...patient.labs].sort((a, b) => b.date.localeCompare(a.date))
  if (sortedLabs[0]) {
    const l = sortedLabs[0]
    const ancVal =
      l.anc ??
      (l.wbc !== undefined && l.neutrophilPct !== undefined
        ? Math.round(((l.wbc * l.neutrophilPct) / 100) * 100) / 100
        : undefined)
    const labBits = [
      l.wbc !== undefined ? `WBC ${l.wbc}` : null,
      ancVal !== undefined ? `ANC ${ancVal}` : null,
      l.hb !== undefined ? `Hb ${l.hb}` : null,
      l.plt !== undefined ? `PLT ${l.plt}` : null,
      l.creatinine !== undefined ? `Cr ${l.creatinine}` : null,
      l.ast !== undefined || l.alt !== undefined
        ? `AST/ALT ${l.ast ?? '-'}/${l.alt ?? '-'}`
        : null,
      l.bilirubinTotal !== undefined ? `Bili ${l.bilirubinTotal}` : null,
    ].filter(Boolean)
    if (labBits.length > 0) {
      lines.push(`XN (${formatShortDate(l.date)}): ${labBits.join(', ')}`)
    }
  }

  // Latest marker per marker name
  if (patient.tumorMarkers.length > 0) {
    const latestByMarker = new Map<string, { value: number; unit: string; date: string }>()
    for (const m of [...patient.tumorMarkers].sort((a, b) => a.date.localeCompare(b.date))) {
      latestByMarker.set(m.name, { value: m.value, unit: m.unit, date: m.date })
    }
    const markerStr = Array.from(latestByMarker.entries())
      .map(([name, info]) => `${name} ${info.value} ${info.unit} (${formatShortDate(info.date)})`)
      .join(' | ')
    lines.push(`Marker: ${markerStr}`)
  }

  if (patient.otherLabsNote?.trim()) {
    lines.push(`XN khác: ${patient.otherLabsNote.trim()}`)
  }

  // Latest Imaging
  const sortedImg = [...patient.imaging].sort((a, b) => b.date.localeCompare(a.date))
  if (sortedImg[0]) {
    const img = sortedImg[0]
    lines.push(
      `CĐHA (${formatShortDate(img.date)} - ${img.modality}${img.region ? ` ${img.region}` : ''}): ${img.summary}`,
    )
  }

  // Active Issues & Pinned Note
  const openIssues = patient.activeIssues.filter((i) => !i.resolved)
  if (openIssues.length > 0 || patient.activeIssuesFreeNote?.trim()) {
    const issueParts = openIssues.map(
      (i) => `${i.title}${i.ctcaeGrade ? ` (G${i.ctcaeGrade})` : ''}`,
    )
    if (patient.activeIssuesFreeNote?.trim()) {
      issueParts.push(patient.activeIssuesFreeNote.trim())
    }
    lines.push(`Vấn đề hiện tại: ${issueParts.join(', ')}`)
  }

  if (patient.pinnedRoundNote?.trim()) {
    lines.push(`Ghi chú đi buồng: ${patient.pinnedRoundNote.trim()}`)
  }

  // Next Plan
  const openPlans = patient.planItems.filter((p) => !p.done)
  if (openPlans.length > 0) {
    if (mode === 'brief') {
      const planStr = openPlans
        .map((p) => `${p.title}${p.dueDate ? ` (${formatShortDate(p.dueDate)})` : ''}`)
        .join('; ')
      lines.push(`Kế hoạch: ${planStr}`)
    } else {
      lines.push('Kế hoạch tiếp theo:')
      for (const p of openPlans) {
        lines.push(
          `  [ ] ${p.title}${p.dueDate ? ` — hẹn ${formatShortDate(p.dueDate)}` : ''}`,
        )
      }
    }
  }

  return lines.join('\n')
}
