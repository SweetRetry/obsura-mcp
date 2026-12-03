import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip"

type Day = { day: string; value: number; detail: string }

const label = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
const dayLabel = (day: string) => label.format(new Date(day))

/** One bar per day, oldest first, against the highest day, which is named. Hover for the others. */
export function DayBars({ days }: { days: Day[] }) {
  const highest = days.reduce((top, day) => (day.value > top.value ? day : top))
  const peak = highest.value
  return (
    <div className="flex flex-col gap-2">
      <ol className="flex h-32 border-b">
        {days.map(({ day, value, detail }) => (
          <Tooltip key={day}>
            <TooltipTrigger
              render={<li className="group flex min-w-0 flex-1 items-end justify-center px-px" />}
            >
              <span
                aria-hidden="true"
                className="w-full max-w-6 rounded-t-sm bg-chart-1 transition-opacity group-hover:opacity-70"
                style={{
                  height: peak > 0 ? `${(value / peak) * 100}%` : 0,
                  minHeight: value > 0 ? 2 : 0,
                }}
              />
              <span className="sr-only">{`${dayLabel(day)}: ${detail}`}</span>
            </TooltipTrigger>
            <TooltipContent>{`${dayLabel(day)}: ${detail}`}</TooltipContent>
          </Tooltip>
        ))}
      </ol>
      <div
        aria-hidden="true"
        className="flex justify-between text-xs text-subtle-foreground tabular-nums"
      >
        <span>{dayLabel(days[0]!.day)}</span>
        <span>{`Highest ${dayLabel(highest.day)}: ${highest.detail}`}</span>
        <span>{dayLabel(days.at(-1)!.day)}</span>
      </div>
    </div>
  )
}
