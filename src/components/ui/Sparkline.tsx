import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react'

interface SparklinePoint {
  date: string
  value: number
}

export function MarkerSparkline({
  points,
  unit,
}: {
  points: SparklinePoint[]
  unit: string
}) {
  if (points.length === 0) return null

  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date))
  const latest = sorted[sorted.length - 1]
  const prev = sorted.length >= 2 ? sorted[sorted.length - 2] : null

  const delta = prev ? latest.value - prev.value : 0
  const pct = prev && prev.value !== 0 ? Math.round((delta / prev.value) * 100) : null
  const trend: 'up' | 'down' | 'flat' =
    !prev || Math.abs(delta) < 0.001 ? 'flat' : delta > 0 ? 'up' : 'down'

  // Build SVG path
  const width = 104
  const height = 30
  const pad = 4
  const values = sorted.map((p) => p.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const range = max - min || 1

  const coords = sorted.map((p, idx) => {
    const x =
      sorted.length === 1
        ? width / 2
        : pad + (idx / (sorted.length - 1)) * (width - pad * 2)
    const y = height - pad - ((p.value - min) / range) * (height - pad * 2)
    return { x, y }
  })

  const pathD = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ')

  const strokeColor =
    trend === 'down'
      ? '#059669' // Decreasing tumor marker is generally favorable
      : trend === 'up'
        ? '#e11d48'
        : '#0284c7'

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-baseline gap-1.5">
          <span className="font-mono-num text-lg font-semibold text-slate-900 dark:text-slate-50">
            {latest.value}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">{unit}</span>
        </div>
        {prev && (
          <div
            className={`mt-0.5 inline-flex items-center gap-0.5 text-[11px] font-medium ${
              trend === 'down'
                ? 'text-emerald-600 dark:text-emerald-400'
                : trend === 'up'
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-500'
            }`}
          >
            {trend === 'up' && <ArrowUpRight className="h-3.5 w-3.5" />}
            {trend === 'down' && <ArrowDownRight className="h-3.5 w-3.5" />}
            {trend === 'flat' && <ArrowRight className="h-3 w-3" />}
            <span>
              {delta > 0 ? '+' : ''}
              {Math.round(delta * 100) / 100}
              {pct !== null ? ` (${pct > 0 ? '+' : ''}${pct}%)` : ''}
            </span>
          </div>
        )}
      </div>

      {sorted.length >= 2 && (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="shrink-0 overflow-visible"
          aria-label="Biểu đồ xu hướng chỉ điểm khối u"
        >
          <path
            d={pathD}
            fill="none"
            stroke={strokeColor}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {coords.map((c, idx) => (
            <circle
              key={idx}
              cx={c.x}
              cy={c.y}
              r={idx === coords.length - 1 ? 3 : 2}
              fill={strokeColor}
            />
          ))}
        </svg>
      )}
    </div>
  )
}
