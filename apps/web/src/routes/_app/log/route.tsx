import { createFileRoute, Link, Outlet, useRouter } from "@tanstack/react-router"
import { Button } from "@workspace/ui/components/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"
import { RefreshCwIcon, ScrollTextIcon, SearchXIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { z } from "zod"

import { ALL, ModelFilter, SearchFilter } from "@/components/app/list-filters"
import { ModelLabel } from "@/components/app/model-label"
import { PageHeader } from "@/components/app/page-header"
import { PageShell } from "@/components/app/page-shell"
import { Pager } from "@/components/app/pager"
import { STATE_LABEL, TaskState } from "@/components/app/task-state"
import { useViewer, ViewerProvider } from "@/components/app/viewer-context"
import { ago, titleOf, usd } from "@/lib/format"
import { isOpen, type State, TASK_STATES } from "@/lib/task-states"
import { tasksPage } from "@/server/tasks.functions"

const pageParam = (page: number) => (page > 1 ? page : undefined)

const search = z.object({
  q: z.string().optional(),
  model: z.string().optional(),
  state: z.enum(TASK_STATES).optional(),
  page: z.number().int().min(1).optional(),
})

type Search = z.infer<typeof search>

export const Route = createFileRoute("/_app/log")({
  validateSearch: search,
  loaderDeps: ({ search: { q, model, state, page } }) => ({ q, model, state, page: page ?? 1 }),
  loader: ({ deps }) => tasksPage({ data: deps }),
  head: () => ({ meta: [{ title: "Log" }] }),
  component: Log,
})

type Task = Awaited<ReturnType<typeof tasksPage>>["tasks"][number]

function Log() {
  const { tasks, total, pageSize, models } = Route.useLoaderData()
  const filters = Route.useSearch()
  const navigate = Route.useNavigate()
  const router = useRouter()
  const [refreshing, setRefreshing] = useState(false)

  const page = filters.page ?? 1
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const filtered = Boolean(filters.q || filters.model || filters.state)
  const openCount = tasks.filter((task) => isOpen(task.state)).length

  const filter = (next: Search) =>
    navigate({ search: (prev) => ({ ...prev, ...next, page: undefined }) })

  useEffect(() => {
    if (openCount === 0) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible")
        void router.invalidate({ filter: (match) => match.routeId === Route.id })
    }, 6000)
    return () => window.clearInterval(timer)
  }, [openCount, router])

  const refresh = async () => {
    setRefreshing(true)
    await router
      .invalidate({ filter: (match) => match.routeId === Route.id })
      .finally(() => setRefreshing(false))
  }

  return (
    <ViewerProvider ids={tasks.map((task) => task.id)}>
      <PageHeader
        crumbs={[{ label: "Log" }]}
        actions={
          openCount > 0 && (
            <Button variant="outline" size="sm" disabled={refreshing} onClick={refresh}>
              <RefreshCwIcon
                data-icon="inline-start"
                className={refreshing ? "animate-spin" : undefined}
              />
              {openCount} running
            </Button>
          )
        }
      />

      <PageShell>
        <div className="flex flex-wrap items-center gap-2">
          <SearchFilter
            value={filters.q}
            label="Search prompts or ID"
            onChange={(q) => void filter({ q })}
          />
          <ModelFilter
            value={filters.model}
            models={models}
            onChange={(model) => void filter({ model })}
          />
          <Select
            value={filters.state ?? ALL}
            onValueChange={(value) =>
              filter({ state: value === ALL ? undefined : (value as State) })
            }
          >
            <SelectTrigger aria-label="State" className="w-34">
              <SelectValue>
                {(value: string) => (value === ALL ? "All states" : STATE_LABEL[value as State])}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All states</SelectItem>
              {TASK_STATES.map((state) => (
                <SelectItem key={state} value={state}>
                  {STATE_LABEL[state]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {filtered && (
            <Button variant="ghost" size="sm" onClick={() => navigate({ search: {} })}>
              Reset
            </Button>
          )}

          {total > 0 && (
            <span className="ml-auto text-xs text-muted-foreground tabular-nums">
              {total.toLocaleString()} {total === 1 ? "task" : "tasks"}
            </span>
          )}
        </div>

        {tasks.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {filtered ? <SearchXIcon /> : <ScrollTextIcon />}
              </EmptyMedia>
              <EmptyTitle>{filtered ? "No matching tasks" : "No tasks yet"}</EmptyTitle>
              <EmptyDescription>
                {filtered
                  ? "Adjust your search or clear active filters."
                  : "Every request an MCP client sends is logged here."}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              {filtered ? (
                <Button variant="secondary" size="sm" onClick={() => navigate({ search: {} })}>
                  Clear filters
                </Button>
              ) : (
                <Button size="sm" render={<Link to="/connect" />} nativeButton={false}>
                  Connect client
                </Button>
              )}
            </EmptyContent>
          </Empty>
        ) : (
          <TaskTable tasks={tasks} />
        )}

        {pages > 1 && (
          <Pager
            page={page}
            pages={pages}
            link={(target) => (
              <Link
                to="/log"
                search={{ ...filters, page: pageParam(target) }}
                activeOptions={{ includeSearch: true, explicitUndefined: true }}
              />
            )}
            onJump={(target) => navigate({ search: { ...filters, page: pageParam(target) } })}
          />
        )}
      </PageShell>
      <Outlet />
    </ViewerProvider>
  )
}

const deliveredOf = (task: Task) =>
  task.answers
    ? "Answers"
    : task.outputs.length > 0
      ? `${task.outputs.length} ${task.outputs.length === 1 ? "file" : "files"}`
      : task.deletedOutputs > 0
        ? "Deleted"
        : "—"

function TaskTable({ tasks }: { tasks: Task[] }) {
  const { captureOrigin } = useViewer()
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">State</TableHead>
            <TableHead>Prompt</TableHead>
            <TableHead>Model</TableHead>
            <TableHead className="text-right">Delivered</TableHead>
            <TableHead className="text-right">Cost</TableHead>
            <TableHead className="pr-5 text-right">Created</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {tasks.map((task) => (
            <TableRow key={task.id} className="group relative">
              <TableCell className="pl-5">
                <TaskState state={task.state} />
              </TableCell>
              <TableCell className="w-full max-w-64">
                <Link
                  to="/log/$taskId"
                  params={{ taskId: task.id }}
                  search
                  resetScroll={false}
                  onClick={(event) => captureOrigin(event.currentTarget.closest("tr"))}
                  className="block truncate font-medium text-foreground outline-none after:absolute after:inset-0 focus-visible:underline"
                >
                  {titleOf(task) || task.id}
                </Link>
                {task.failure && (
                  <span className="block truncate text-xs text-destructive">{task.failure}</span>
                )}
              </TableCell>
              <TableCell>
                <ModelLabel id={task.model} className="text-muted-foreground" />
              </TableCell>
              <TableCell className="text-right text-xs tabular-nums">
                <span className="text-muted-foreground">{deliveredOf(task)}</span>
              </TableCell>
              <TableCell className="text-right font-mono text-xs tabular-nums">
                {usd(task.costUsd ?? task.quoteUsd)}
              </TableCell>
              <TableCell className="pr-5 text-right text-xs tabular-nums">
                <span className="text-muted-foreground">{ago(task.createdAt)}</span>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
