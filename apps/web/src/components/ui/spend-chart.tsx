import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  XAxis,
  YAxis,
} from "@workspace/ui/components/chart"
import { ToggleGroup, ToggleGroupItem } from "@workspace/ui/components/toggle-group"
import { useId, useState } from "react"

import { spend } from "@/lib/format"

export type SpendBucket = {
  bucket: string
  costUsd: number
  tasks: number
  failed: number
}

type Metric = "costUsd" | "tasks"

const dayShort = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
})
const hourShort = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "UTC",
})

const formatBucket = (bucket: string, hourly: boolean) =>
  hourly ? `${hourShort.format(new Date(bucket))} UTC` : dayShort.format(new Date(bucket))

const formatAxisTick = (bucket: string, hourly: boolean) =>
  hourly ? hourShort.format(new Date(bucket)) : dayShort.format(new Date(bucket))

const formatYAxis = (value: number, metric: Metric) => {
  if (metric === "tasks") return String(Math.round(value))
  if (value === 0) return "$0"
  if (value < 1) return `$${value.toFixed(2)}`
  if (value < 100) return `$${value.toFixed(1)}`
  return `$${Math.round(value)}`
}

const CHART_CONFIG = {
  costUsd: { label: "Spend", color: "var(--chart-1)" },
  tasks: { label: "Generations", color: "var(--chart-2)" },
} satisfies ChartConfig

export function SpendChart({ series, hourly }: { series: SpendBucket[]; hourly: boolean }) {
  const [metric, setMetric] = useState<Metric>("costUsd")
  const gradientId = useId().replace(/:/g, "")

  const hasData = series.some((item) => item.costUsd > 0 || item.tasks > 0)
  const peak = series.reduce<SpendBucket | null>(
    (top, item) => (!top || item[metric] > top[metric] ? item : top),
    null
  )

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h2 className="text-sm font-medium text-foreground">
            {metric === "costUsd" ? "Spend over time" : "Generations over time"}
          </h2>
          {hasData && peak && peak[metric] > 0 && (
            <span className="text-xs text-muted-foreground tabular-nums">
              Peak {metric === "costUsd" ? spend(peak.costUsd) : peak.tasks} on{" "}
              {formatBucket(peak.bucket, hourly)}
            </span>
          )}
        </div>

        <ToggleGroup
          variant="segmented"
          size="sm"
          spacing={0}
          value={[metric]}
          onValueChange={(value: string[]) => value[0] && setMetric(value[0] as Metric)}
          aria-label="Chart metric"
        >
          <ToggleGroupItem value="costUsd">Spend</ToggleGroupItem>
          <ToggleGroupItem value="tasks">Volume</ToggleGroupItem>
        </ToggleGroup>
      </div>

      {!hasData ? (
        <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-border/70 bg-background/40">
          <p className="text-xs text-muted-foreground">No usage recorded in this window.</p>
        </div>
      ) : (
        <ChartContainer config={CHART_CONFIG} className="aspect-auto h-64 w-full">
          {metric === "costUsd" ? (
            <AreaChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-costUsd)" stopOpacity={0.32} />
                  <stop offset="100%" stopColor="var(--color-costUsd)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                stroke="var(--border)"
                strokeOpacity={0.65}
                strokeDasharray="3 3"
              />
              <XAxis
                dataKey="bucket"
                tickLine={false}
                axisLine={false}
                tickMargin={10}
                minTickGap={32}
                tickFormatter={(value: string) => formatAxisTick(value, hourly)}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                width={52}
                tickFormatter={(value: number) => formatYAxis(value, "costUsd")}
              />
              <ChartTooltip
                cursor={{ stroke: "var(--border)", strokeWidth: 1 }}
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload as SpendBucket | undefined
                  if (!active || !row) return null
                  return <BucketTooltip row={row} hourly={hourly} />
                }}
              />
              <Area
                type="monotone"
                dataKey="costUsd"
                stroke="var(--color-costUsd)"
                strokeWidth={2}
                fill={`url(#${gradientId})`}
                activeDot={{
                  r: 4,
                  fill: "var(--color-costUsd)",
                  stroke: "var(--background)",
                  strokeWidth: 2,
                }}
              />
            </AreaChart>
          ) : (
            <BarChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid
                vertical={false}
                stroke="var(--border)"
                strokeOpacity={0.65}
                strokeDasharray="3 3"
              />
              <XAxis
                dataKey="bucket"
                tickLine={false}
                axisLine={false}
                tickMargin={10}
                minTickGap={32}
                tickFormatter={(value: string) => formatAxisTick(value, hourly)}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                width={42}
                allowDecimals={false}
                tickFormatter={(value: number) => formatYAxis(value, "tasks")}
              />
              <ChartTooltip
                cursor={{ fill: "var(--surface-2)", opacity: 0.45 }}
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload as SpendBucket | undefined
                  if (!active || !row) return null
                  return <BucketTooltip row={row} hourly={hourly} />
                }}
              />
              <Bar
                dataKey="tasks"
                fill="var(--color-tasks)"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
            </BarChart>
          )}
        </ChartContainer>
      )}
    </div>
  )
}

function BucketTooltip({ row, hourly }: { row: SpendBucket; hourly: boolean }) {
  return (
    <div className="min-w-36 rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lg">
      <p className="mb-1.5 font-medium text-foreground">{formatBucket(row.bucket, hourly)}</p>
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2 rounded-full bg-chart-1" aria-hidden="true" />
            Spend
          </span>
          <span className="font-mono font-medium text-foreground tabular-nums">
            {spend(row.costUsd)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2 rounded-full bg-chart-2" aria-hidden="true" />
            Tasks
          </span>
          <span className="font-mono font-medium text-foreground tabular-nums">{row.tasks}</span>
        </div>
        {row.failed > 0 && (
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-destructive">
              <span className="size-2 rounded-full bg-destructive" aria-hidden="true" />
              Failed
            </span>
            <span className="font-mono font-medium text-destructive tabular-nums">
              {row.failed}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
