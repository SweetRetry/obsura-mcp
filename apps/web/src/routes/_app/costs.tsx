import { createFileRoute } from "@tanstack/react-router"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"
import { z } from "zod"

import { PageHeader } from "@/components/app/page-header"
import { RangePicker } from "@/components/app/range-picker"
import { DayBars } from "@/components/ui/day-bars"
import { ShareBar } from "@/components/ui/share-bar"
import { generations, modelName, runs, spend } from "@/lib/format"
import { costsPage } from "@/server/admin.functions"

export const Route = createFileRoute("/_app/costs")({
  validateSearch: z.object({ days: z.number().int().min(1).max(366).optional() }),
  loaderDeps: ({ search }) => ({ days: search.days ?? 30 }),
  loader: ({ deps }) => costsPage({ data: deps }),
  head: () => ({ meta: [{ title: "Costs" }] }),
  component: Costs,
})

function Costs() {
  const { basis, totals, byModel, byDay } = Route.useLoaderData()
  const { days } = Route.useLoaderDeps()
  const navigate = Route.useNavigate()
  const total = totals?.costUsd ?? 0
  const lost = totals?.possiblyBilledRuns ?? 0
  const counts = [
    generations(totals?.tasks ?? 0),
    totals?.failed && `${totals.failed} failed`,
    totals?.open && `${totals.open} still running`,
    totals?.unpricedTasks && `${totals.unpricedTasks} without a price`,
  ]

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Costs" }]}
        actions={
          <RangePicker days={days} onChange={(next) => navigate({ search: { days: next } })} />
        }
      />
      <div className="flex max-w-4xl flex-col gap-8 p-4 lg:p-6">
        <section className="flex flex-col gap-1">
          <h2 className="text-sm text-muted-foreground">
            {days === 1 ? "Last 24 hours" : `Last ${days} days`}
          </h2>
          <p className="text-3xl font-semibold tabular-nums">{spend(total)}</p>
          <p className="text-sm text-muted-foreground">{counts.filter(Boolean).join(", ")}</p>
          {lost > 0 && (
            <p className="text-sm text-warning">
              {runs(lost)} possibly billed without delivering, not in the total
            </p>
          )}
        </section>

        {total > 0 && byDay.length > 0 && (
          <section aria-label="Cost by day">
            <DayBars
              days={byDay.map((row) => ({
                day: row.day,
                value: row.costUsd,
                detail: `${spend(row.costUsd)}, ${generations(row.tasks)}`,
              }))}
            />
          </section>
        )}

        {byModel.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Model</TableHead>
                <TableHead className="hidden w-1/3 sm:table-cell">
                  <span className="sr-only">Share</span>
                </TableHead>
                <TableHead className="text-right">Generations</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Failed</TableHead>
                <TableHead className="text-right">Cost</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {byModel.map((row) => (
                <TableRow key={row.model}>
                  <TableCell>{modelName(row.model)}</TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <ShareBar value={row.costUsd ?? 0} total={total} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{row.tasks}</TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">
                    {row.failed}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.unpricedTasks === row.tasks ? "No price" : spend(row.costUsd ?? 0)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        <p className="text-xs text-muted-foreground">{basis}</p>
      </div>
    </>
  )
}
