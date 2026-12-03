import { ToggleGroup, ToggleGroupItem } from "@workspace/ui/components/toggle-group"

const RANGES = [1, 7, 30, 90] as const

export function RangePicker({
  days,
  onChange,
}: {
  days: number
  onChange: (days: number) => void
}) {
  return (
    <ToggleGroup
      variant="segmented"
      size="sm"
      spacing={0}
      value={[String(days)]}
      onValueChange={(value: string[]) => value[0] && onChange(Number(value[0]))}
      aria-label="Time range"
    >
      {RANGES.map((range) => (
        <ToggleGroupItem key={range} value={String(range)}>
          {range === 1 ? "24h" : `${range}d`}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
