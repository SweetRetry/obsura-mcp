import { createFileRoute, Link, useHydrated } from "@tanstack/react-router"
import { modelOf } from "@workspace/model-providers"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card"
import { Skeleton } from "@workspace/ui/components/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"
import {
  AlertTriangleIcon,
  ArrowUpRightIcon,
  BoxesIcon,
  PlugIcon,
  TerminalIcon,
} from "lucide-react"
import { lazy, Suspense } from "react"
import { z } from "zod"

import { ModelLabel } from "@/components/app/model-label"
import { CopyButton } from "@/components/app/copy-button"
import { PageHeader } from "@/components/app/page-header"
import { PageShell } from "@/components/app/page-shell"
import { RangePicker } from "@/components/app/range-picker"
import { TaskState } from "@/components/app/task-state"
import { isOpen } from "@/lib/task-states"
import { Thumb } from "@/components/app/thumb"
import { ModelSwatch, ShareMeter, SpendMix } from "@/components/ui/spend-mix"
import { ago, modelName, runs, spend, titleOf, usd } from "@/lib/format"
import { consolePage } from "@/server/console.functions"

const LazySpendChart = lazy(() =>
  import("@/components/ui/spend-chart").then((module) => ({ default: module.SpendChart }))
)

const MODALITY_LABEL = {
  image: "Image",
  video: "Video",
  audio: "Audio",
  decision: "Decision",
} as const

export const Route = createFileRoute("/_app/")({
  validateSearch: z.object({ days: z.number().int().min(1).max(366).optional() }),
  loaderDeps: ({ search }) => ({ days: search.days ?? 30 }),
  loader: ({ deps }) => consolePage({ data: deps }),
  head: () => ({ meta: [{ title: "Overview" }] }),
  component: ConsoleOverview,
})

function ConsoleOverview() {
  const { hourly, totals, byModel, series, recent, platform } = Route.useLoaderData()
  const { days } = Route.useLoaderDeps()
  const navigate = Route.useNavigate()
  const hydrated = useHydrated()

  const totalCost = totals?.costUsd ?? 0
  const totalTasks = totals?.tasks ?? 0
  const succeeded = totals?.succeeded ?? 0
  const failed = totals?.failed ?? 0
  const open = totals?.open ?? 0
  const lost = totals?.possiblyBilledRuns ?? 0
  const unpriced = totals?.unpricedTasks ?? 0

  const finished = totalTasks - open
  const successRate = finished > 0 ? Math.round((succeeded / finished) * 100) : null
  const avgCost = totalTasks > 0 ? totalCost / totalTasks : null
  const dailyRate = days > 1 && totalCost > 0 ? totalCost / days : null

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Overview" }]}
        actions={
          <RangePicker days={days} onChange={(next) => navigate({ search: { days: next } })} />
        }
      />

      <PageShell>
        {lost > 0 && (
          <Alert>
            <AlertTriangleIcon className="text-warning" />
            <AlertDescription>
              {runs(lost)} lost before confirmation and excluded from total spend.
            </AlertDescription>
          </Alert>
        )}

        <section aria-label="Key metrics" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <MetricCard
            label="Spend"
            value={spend(totalCost)}
            note={
              dailyRate !== null
                ? `${spend(dailyRate)} / day`
                : days === 1
                  ? "Last 24 hours"
                  : `Last ${days} days`
            }
          />
          <MetricCard
            label="Generations"
            value={totalTasks.toLocaleString()}
            note={
              open > 0
                ? `${open} running`
                : unpriced > 0
                  ? `${unpriced} unpriced`
                  : `${succeeded} delivered`
            }
          />
          <MetricCard
            label="Avg / task"
            value={avgCost !== null ? usd(avgCost) : "—"}
            note={byModel.length > 0 ? `${byModel.length} active models` : "No activity"}
          />
          <MetricCard
            label="Success rate"
            value={successRate !== null ? `${successRate}%` : "—"}
            note={failed > 0 ? `${failed} failed` : "0 failed"}
          />
        </section>

        <section className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-8">
            <CardContent>
              {hydrated ? (
                <Suspense fallback={<Skeleton className="h-72 w-full" />}>
                  <LazySpendChart series={series} hourly={hourly} />
                </Suspense>
              ) : (
                <Skeleton className="h-72 w-full" />
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-4">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-sm font-medium">Recent</CardTitle>
              <Link
                to="/tasks"
                className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                <span>View all</span>
                <ArrowUpRightIcon className="size-3.5" />
              </Link>
            </CardHeader>

            <CardContent className="flex flex-1 flex-col px-0 pb-0">
              {recent.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 px-5 py-10 text-center">
                  <p className="text-xs text-muted-foreground">No generations yet.</p>
                  <Button
                    size="sm"
                    variant="outline"
                    render={<Link to="/connect" />}
                    nativeButton={false}
                  >
                    Connect client
                  </Button>
                </div>
              ) : (
                <ul className="divide-y divide-border/60">
                  {recent.map((task) => (
                    <li key={task.id}>
                      <Link
                        to="/tasks/$taskId"
                        params={{ taskId: task.id }}
                        className="flex items-center gap-3 px-5 py-2.5 transition-colors hover:bg-surface-2/45"
                      >
                        <Thumb
                          id={task.id}
                          prompt={titleOf(task)}
                          outputs={task.outputs}
                          pending={isOpen(task.state)}
                          answered={task.answers !== null}
                          thumbWidth={160}
                          eager
                          className="size-10 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-foreground">
                            {titleOf(task)}
                          </p>
                          <div className="mt-0.5 flex items-center justify-between gap-2">
                            <ModelLabel id={task.model} className="text-xs text-muted-foreground" />
                            {task.state === "succeeded" ? (
                              <span className="shrink-0 text-xs text-subtle-foreground tabular-nums">
                                {ago(task.createdAt)}
                              </span>
                            ) : (
                              <TaskState state={task.state} />
                            )}
                          </div>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </section>

        <section aria-label="Platform status" className="grid gap-4 sm:grid-cols-3">
          <Link to="/models" className="group block outline-none">
            <Card variant="interactive" size="sm" className="h-full">
              <CardContent className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    <BoxesIcon className="size-3.5" aria-hidden="true" />
                    Models
                  </span>
                  <span className="text-sm font-medium text-foreground tabular-nums">
                    {platform.activeModels} / {platform.totalModels} enabled
                  </span>
                  {platform.keylessProviders > 0 && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-warning">
                      <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
                      {platform.keylessProviders} provider missing key
                    </span>
                  )}
                </div>
                <ArrowUpRightIcon className="size-4 shrink-0 text-subtle-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </CardContent>
            </Card>
          </Link>

          <Link to="/connect" className="group block outline-none">
            <Card variant="interactive" size="sm" className="h-full">
              <CardContent className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    <PlugIcon className="size-3.5" aria-hidden="true" />
                    Clients
                  </span>
                  <span className="text-sm font-medium text-foreground tabular-nums">
                    {platform.activeClients} authorized
                  </span>
                </div>
                <ArrowUpRightIcon className="size-4 shrink-0 text-subtle-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </CardContent>
            </Card>
          </Link>

          <Card size="sm" className="h-full">
            <CardContent className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <TerminalIcon className="size-3.5" aria-hidden="true" />
                  MCP endpoint
                </span>
                <span className="truncate font-mono text-xs text-foreground">
                  {platform.mcpUrl}
                </span>
              </div>
              <CopyButton text={platform.mcpUrl} label="Copy MCP URL" />
            </CardContent>
          </Card>
        </section>

        {byModel.length > 0 && (
          <Card>
            <CardHeader className="gap-4">
              <CardTitle className="text-sm font-medium">Spend by model</CardTitle>
              <SpendMix
                total={totalCost}
                items={byModel.map((row) => ({
                  id: row.model,
                  label: modelName(row.model),
                  value: row.costUsd ?? 0,
                }))}
              />
            </CardHeader>

            <CardContent className="px-0 pb-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Model</TableHead>
                    <TableHead className="hidden sm:table-cell">Type</TableHead>
                    <TableHead className="hidden w-52 md:table-cell">Share</TableHead>
                    <TableHead className="text-right">Tasks</TableHead>
                    <TableHead className="hidden text-right sm:table-cell">Failed</TableHead>
                    <TableHead className="hidden text-right lg:table-cell">Avg</TableHead>
                    <TableHead className="pr-5 text-right">Spend</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {byModel.map((row, index) => {
                    const spec = modelOf(row.model)
                    const rowCost = row.costUsd ?? 0
                    const rowAvg = row.tasks > 0 ? rowCost / row.tasks : null
                    const unpricedOnly = row.unpricedTasks === row.tasks
                    return (
                      <TableRow key={row.model} className="group relative">
                        <TableCell className="pl-5">
                          <Link
                            to="/tasks"
                            search={{ model: row.model }}
                            className="inline-flex items-center gap-2.5 font-medium text-foreground outline-none after:absolute after:inset-0 focus-visible:underline"
                          >
                            <ModelSwatch index={index} />
                            <ModelLabel id={row.model} />
                            <ArrowUpRightIcon className="size-3.5 text-subtle-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                          </Link>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          {spec ? (
                            <Badge variant="outline">{MODALITY_LABEL[spec.modality]}</Badge>
                          ) : (
                            <span className="text-xs text-subtle-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          <ShareMeter value={rowCost} total={totalCost} index={index} />
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {row.tasks.toLocaleString()}
                        </TableCell>
                        <TableCell className="hidden text-right font-mono text-xs tabular-nums sm:table-cell">
                          <span
                            className={
                              row.failed > 0 ? "text-destructive" : "text-subtle-foreground"
                            }
                          >
                            {row.failed}
                          </span>
                        </TableCell>
                        <TableCell className="hidden text-right font-mono text-xs tabular-nums lg:table-cell">
                          <span className="text-muted-foreground">
                            {unpricedOnly ? "—" : usd(rowAvg)}
                          </span>
                        </TableCell>
                        <TableCell className="pr-5 text-right font-mono text-xs font-medium tabular-nums">
                          {unpricedOnly ? "Unpriced" : spend(rowCost)}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        <p className="text-xs text-subtle-foreground">
          Estimated from catalog list prices. Not a provider invoice.
        </p>
      </PageShell>
    </>
  )
}

function MetricCard({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-1.5">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
          {value}
        </span>
        <span className="text-xs text-subtle-foreground tabular-nums">{note}</span>
      </CardContent>
    </Card>
  )
}
