import { useEffect, useRef, useState } from 'react'

/** Grouped vertical bars drawn as HTML so they stay crisp and responsive. */
export function Bars({ data, series, height = 200 }: { data: { label: string; values: number[] }[]; series: { name: string; color: string }[]; height?: number }) {
  const max = Math.max(1, ...data.flatMap((d) => d.values))
  return (
    <div>
      <div className="flex items-end gap-2" style={{ height }}>
        {data.map((d) => (
          <div key={d.label} className="flex h-full flex-1 flex-col justify-end">
            <div className="flex h-full items-end justify-center gap-0.5">
              {d.values.map((v, i) => (
                <div key={i} className="w-full max-w-[18px] rounded-t-[4px]" style={{ height: `${(v / max) * 100}%`, background: series[i].color }} title={`${series[i].name}: ${v.toLocaleString('en-IN')}`} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2 text-[12px] text-ink-3">
        {data.map((d) => <div key={d.label} className="flex-1 truncate text-center">{d.label}</div>)}
      </div>
      <Legend series={series} />
    </div>
  )
}

export function Legend({ series }: { series: { name: string; color: string }[] }) {
  return (
    <div className="mt-3 flex flex-wrap gap-4 text-sm text-ink-2">
      {series.map((s) => <span key={s.name} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />{s.name}</span>)}
    </div>
  )
}

/** Line chart sized to its box with a ResizeObserver. */
export function Lines({ labels, series, height = 220 }: { labels: string[]; series: { name: string; color: string; values: number[] }[]; height?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(600)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  const pad = { l: 36, r: 18, t: 10, b: 22 }
  const max = Math.max(1, ...series.flatMap((s) => s.values)) * 1.1
  const x = (i: number) => pad.l + (i / Math.max(1, labels.length - 1)) * (w - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - v / max) * (height - pad.t - pad.b)
  const ticks = [...new Set([0, 0.5, 1].map((f) => Math.round(max * f)))]
  const narrow = w < 420
  return (
    <div ref={ref}>
      <svg width={w} height={height} role="img" aria-label={series.map((s) => s.name).join(' and ')}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke="#e2e2db" />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#5f5f58">{t >= 1000 ? `${Math.round(t / 100) / 10}k` : t}</text>
          </g>
        ))}
        {labels.map((l, i) => (!narrow || i % 2 === 0) && <text key={l + i} x={x(i)} y={height - 6} textAnchor={i === labels.length - 1 ? 'end' : i === 0 ? 'start' : 'middle'} fontSize="11" fill="#5f5f58">{l}</text>)}
        {series.filter((s) => s.values.length > 0).map((s) => (
          <g key={s.name}>
            <polyline fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
            <circle cx={x(s.values.length - 1)} cy={y(s.values[s.values.length - 1])} r="4" fill={s.color} />
          </g>
        ))}
      </svg>
      <Legend series={series} />
    </div>
  )
}

/** Horizontal meter rows with a % width. */
export function Meter({ rows }: { rows: { label: string; value: number; display?: string; color?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="flex justify-between gap-3 text-sm"><span>{r.label}</span><span className="tabular-nums text-ink-2">{r.display ?? r.value.toLocaleString('en-IN')}</span></div>
          <div className="mt-1 h-2 rounded-full bg-mist"><div className="h-2 rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: r.color ?? '#111111' }} /></div>
        </div>
      ))}
    </div>
  )
}
