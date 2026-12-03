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
import { InputGroup, InputGroupAddon, InputGroupInput } from "@workspace/ui/components/input-group"
import { Pagination, PaginationContent, PaginationItem } from "@workspace/ui/components/pagination"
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
import { ToggleGroup, ToggleGroupItem } from "@workspace/ui/components/toggle-group"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ImagesIcon,
  LayoutGridIcon,
  ListIcon,
  RefreshCwIcon,
  SearchIcon,
  SearchXIcon,
  XIcon,
} from "lucide-react"
import { useEffect, useState } from "react"
import { z } from "zod"

import { PageHeader } from "@/components/app/page-header"
import { PageShell } from "@/components/app/page-shell"
import { TaskListProvider, useTaskList } from "@/components/app/task-list-context"
import { isOpen, type State, STATE_LABEL, STATES, TaskState } from "@/components/app/task-state"
import { Thumb } from "@/components/app/thumb"
import { ago, modelName, usd } from "@/lib/format"
import { tasksPage } from "@/server/admin.functions"

const ALL = "all"

const search = z.object({
  q: z.string().optional(),
  model: z.string().optional(),
  state: z.enum(STATES).optional(),
  page: z.number().int().min(1).optional(),
  view: z.enum(["list", "grid"]).optional(),
})

type Search = z.infer<typeof search>

export const Route = createFileRoute("/_app/tasks")({
  validateSearch: search,
  loaderDeps: ({ search: { q, model, state, page } }) => ({ q, model, state, page: page ?? 1 }),
  loader: ({ deps }) => tasksPage({ data: deps }),
  head: () => ({ meta: [{ title: "Generations" }] }),
  component: Tasks,
})

type Task = Awaited<ReturnType<typeof tasksPage>>["tasks"][number]

function Tasks() {
  const { tasks, total, pageSize, models } = Route.useLoaderData()
  const filters = Route.useSearch()
  const navigate = Route.useNavigate()
  const router = useRouter()
  const [refreshing, setRefreshing] = useState(false)

  const page = filters.page ?? 1
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const view = filters.view ?? "grid"
  const filtered = Boolean(filters.q || filters.model || filters.state)
  const openCount = tasks.filter((task) => isOpen(task.state)).length
  const taskIds = tasks.map((task) => task.id)

  const filter = (next: Search) =>
    navigate({ search: (prev) => ({ ...prev, ...next, page: undefined }) })

  useEffect(() => {
    if (openCount === 0) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void router.invalidate()
    }, 6000)
    return () => window.clearInterval(timer)
  }, [openCount, router])

  const refresh = async () => {
    setRefreshing(true)
    await router.invalidate().finally(() => setRefreshing(false))
  }

  return (
    <TaskListProvider taskIds={taskIds}>
      <PageHeader
        crumbs={[{ label: "Generations" }]}
        actions={
          <>
            {openCount > 0 && (
              <Button variant="outline" size="sm" disabled={refreshing} onClick={refresh}>
                <RefreshCwIcon
                  data-icon="inline-start"
                  className={refreshing ? "animate-spin" : undefined}
                />
                {openCount} running
              </Button>
            )}
            <ToggleGroup
              variant="segmented"
              size="sm"
              spacing={0}
              value={[view]}
              onValueChange={(value: string[]) =>
                value[0] &&
                navigate({
                  search: (prev) => ({
                    ...prev,
                    view: value[0] === "list" ? "list" : undefined,
                  }),
                })
              }
            >
              <ToggleGroupItem value="grid" aria-label="Grid view">
                <LayoutGridIcon />
              </ToggleGroupItem>
              <ToggleGroupItem value="list" aria-label="List view">
                <ListIcon />
              </ToggleGroupItem>
            </ToggleGroup>
          </>
        }
      />

      <PageShell>
        <div className="flex flex-wrap items-center gap-2">
          <form
            className="w-full sm:w-64 lg:w-72"
            onSubmit={(event) => {
              event.preventDefault()
              const q = String(new FormData(event.currentTarget).get("q") ?? "").trim()
              void filter({ q: q || undefined })
            }}
          >
            <InputGroup>
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                name="q"
                key={filters.q}
                defaultValue={filters.q}
                placeholder="Search prompts or ID"
                aria-label="Search prompts or ID"
              />
              {filters.q && (
                <InputGroupAddon align="inline-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Clear search"
                    onClick={() => void filter({ q: undefined })}
                  >
                    <XIcon />
                  </Button>
                </InputGroupAddon>
              )}
            </InputGroup>
          </form>

          <Select
            value={filters.model ?? ALL}
            onValueChange={(value) => filter({ model: value === ALL ? undefined : String(value) })}
          >
            <SelectTrigger aria-label="Model" className="w-44">
              <SelectValue>
                {(value: string) => (value === ALL ? "All models" : modelName(value))}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All models</SelectItem>
              {models.map((model) => (
                <SelectItem key={model} value={model}>
                  {modelName(model)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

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
              {STATES.map((state) => (
                <SelectItem key={state} value={state}>
                  {STATE_LABEL[state]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {filtered && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate({ search: (prev) => ({ view: prev.view }) })}
            >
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
              <EmptyMedia variant="icon">{filtered ? <SearchXIcon /> : <ImagesIcon />}</EmptyMedia>
              <EmptyTitle>{filtered ? "No matching tasks" : "No generations yet"}</EmptyTitle>
              <EmptyDescription>
                {filtered
                  ? "Adjust your search or clear active filters."
                  : "Connect an MCP client to generate images, video, or audio."}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              {filtered ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate({ search: (prev) => ({ view: prev.view }) })}
                >
                  Clear filters
                </Button>
              ) : (
                <Button size="sm" render={<Link to="/connect" />} nativeButton={false}>
                  Connect client
                </Button>
              )}
            </EmptyContent>
          </Empty>
        ) : view === "grid" ? (
          <TaskGrid tasks={tasks} />
        ) : (
          <TaskTable tasks={tasks} />
        )}

        {pages > 1 && (
          <Pagination>
            <PaginationContent>
              <PaginationItem>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => navigate({ search: { ...filters, page: page - 1 } })}
                >
                  <ChevronLeftIcon data-icon="inline-start" />
                  Previous
                </Button>
              </PaginationItem>
              <PaginationItem>
                <span className="px-4 text-xs text-muted-foreground tabular-nums">
                  {page} / {pages}
                </span>
              </PaginationItem>
              <PaginationItem>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= pages}
                  onClick={() => navigate({ search: { ...filters, page: page + 1 } })}
                >
                  Next
                  <ChevronRightIcon data-icon="inline-end" />
                </Button>
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        )}
      </PageShell>
      <Outlet />
    </TaskListProvider>
  )
}

function TaskTable({ tasks }: { tasks: Task[] }) {
  const { captureOrigin } = useTaskList()
  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-16">
              <span className="sr-only">Preview</span>
            </TableHead>
            <TableHead>Prompt</TableHead>
            <TableHead>Model</TableHead>
            <TableHead>State</TableHead>
            <TableHead className="text-right">Cost</TableHead>
            <TableHead className="text-right">Created</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {tasks.map((task) => (
            <TableRow key={task.id} className="group relative">
              <TableCell>
                <Thumb
                  id={task.id}
                  prompt={task.prompt}
                  outputs={task.outputs}
                  pending={isOpen(task.state)}
                  className="size-11"
                />
              </TableCell>
              <TableCell className="max-w-md">
                <Link
                  to="/tasks/$taskId"
                  params={{ taskId: task.id }}
                  search
                  onClick={(event) => captureOrigin(event.currentTarget.closest("tr"))}
                  className="line-clamp-2 font-medium whitespace-normal text-foreground outline-none after:absolute after:inset-0 focus-visible:underline"
                >
                  {task.prompt}
                </Link>
              </TableCell>
              <TableCell>
                <span className="text-muted-foreground">{modelName(task.model)}</span>
              </TableCell>
              <TableCell>
                <TaskState state={task.state} />
              </TableCell>
              <TableCell className="text-right font-mono text-xs tabular-nums">
                {usd(task.costUsd ?? task.quoteUsd)}
              </TableCell>
              <TableCell className="text-right text-xs tabular-nums">
                <span className="text-muted-foreground">{ago(task.createdAt)}</span>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function TaskGrid({ tasks }: { tasks: Task[] }) {
  const { captureOrigin } = useTaskList()
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {tasks.map((task) => (
        <li key={task.id}>
          <Link
            to="/tasks/$taskId"
            params={{ taskId: task.id }}
            search
            onClick={(event) => captureOrigin(event.currentTarget)}
            className="group flex h-full flex-col overflow-hidden rounded-xl border border-border/80 bg-card transition-colors hover:border-input focus-visible:outline-none"
          >
            <Thumb
              id={task.id}
              prompt={task.prompt}
              outputs={task.outputs}
              pending={isOpen(task.state)}
              zoomOnHover
              className="aspect-square w-full rounded-none"
            />
            <div className="flex flex-1 flex-col gap-2 p-3">
              <p className="line-clamp-2 text-sm leading-snug font-medium text-foreground">
                {task.prompt}
              </p>
              <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                <span className="min-w-0 truncate text-xs text-muted-foreground">
                  {modelName(task.model)}
                </span>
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
  )
}
