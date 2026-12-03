/** How much of a whole a row holds, beside the number that says it exactly. */
export function ShareBar({ value, total }: { value: number; total: number }) {
  return (
    <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <div
        className="h-full rounded-full bg-chart-5"
        style={{ width: total > 0 ? `${(value / total) * 100}%` : 0 }}
      />
    </div>
  )
}
