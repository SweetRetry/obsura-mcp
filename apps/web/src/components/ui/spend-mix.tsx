const SERIES_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
] as const

function swatchColorOf(index: number) {
  return SERIES_COLORS[Math.min(index, SERIES_COLORS.length - 1)]!
}

export function SpendMix({
  items,
  total,
}: {
  items: { id: string; label: string; value: number }[]
  total: number
}) {
  if (total <= 0 || items.length === 0) return null

  const top = items.slice(0, 4).filter((item) => item.value > 0)
  const restValue = items.slice(4).reduce((sum, item) => sum + item.value, 0)
  const segments =
    restValue > 0 ? [...top, { id: "__other", label: "Other", value: restValue }] : top

  if (segments.length === 0) return null

  return (
    <div className="flex flex-col gap-3">
      <div
        aria-hidden="true"
        className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-surface-2"
      >
        {segments.map((segment, index) => {
          const pct = (segment.value / total) * 100
          return (
            <div
              key={segment.id}
              className="h-full first:rounded-l-full last:rounded-r-full"
              style={{
                width: `${pct}%`,
                minWidth: pct > 0 ? 4 : 0,
                backgroundColor: swatchColorOf(index),
              }}
            />
          )
        })}
      </div>

      <ul className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
        {segments.map((segment, index) => {
          const pct = Math.round((segment.value / total) * 100)
          return (
            <li key={segment.id} className="inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: swatchColorOf(index) }}
              />
              <span className="text-foreground">{segment.label}</span>
              <span className="font-mono text-muted-foreground tabular-nums">{pct}%</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function ShareMeter({
  value,
  total,
  index,
}: {
  value: number
  total: number
  index: number
}) {
  const ratio = total > 0 ? Math.max(0, Math.min(1, value / total)) : 0
  const pct = Math.round(ratio * 100)
  return (
    <div className="flex items-center gap-3">
      <div aria-hidden="true" className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
        <div
          className="h-full rounded-full"
          style={{
            width: `${ratio * 100}%`,
            minWidth: value > 0 ? 3 : 0,
            backgroundColor: swatchColorOf(index),
          }}
        />
      </div>
      <span className="w-9 text-right font-mono text-xs text-muted-foreground tabular-nums">
        {pct}%
      </span>
    </div>
  )
}

export function ModelSwatch({ index }: { index: number }) {
  return (
    <span
      aria-hidden="true"
      className="size-2 shrink-0 rounded-full"
      style={{ backgroundColor: swatchColorOf(index) }}
    />
  )
}
