import { generationTask } from "@db/schema"
import type { Layer } from "@workspace/model-providers"
import { and, count, db, desc, eq, gte, lt, or, sql, sum } from "void/db"

import { answersOf, outputUrl } from "./runs.server"
import type { TaskRow } from "./tasks.server"

export const COST_BASIS =
  "Catalog list prices; CNY converted at the pinned rate. Not a provider invoice."

export function taskView(task: TaskRow) {
  let pendingRuns = 0
  const outputs: {
    url: string
    mime: string
    bytes: number
    width?: number
    height?: number
    durationMs?: number
    layer?: Layer
    text?: string
  }[] = []
  for (const run of task.runStates) {
    if ("pending" in run) pendingRuns += 1
    if ("stored" in run) {
      for (const file of run.stored) {
        outputs.push({
          url: outputUrl(file),
          mime: file.mime,
          bytes: file.bytes,
          width: file.width,
          height: file.height,
          durationMs: file.durationMs,
          layer: file.layer,
          ...(file.text && { text: file.text }),
        })
      }
    }
  }
  return {
    id: task.id,
    state: task.state,
    model: task.model,
    modality: task.modality,
    prompt: task.prompt,
    params: task.params,
    references: task.references,
    questions: task.questions,
    runs: task.runs,
    pendingRuns,
    outputs,
    answers: answersOf(task.runStates),
    failure: task.failure,
    quoteUsd: task.quoteUsd,
    costUsd: task.costUsd,
    tokens: task.tokens,
    possiblyBilledRuns: task.lostRuns,
    clientId: task.clientId,
    createdAt: task.createdAt.toISOString(),
    finishedAt: task.finishedAt?.toISOString() ?? null,
  }
}

export type TaskView = ReturnType<typeof taskView>

export type Range = { since?: Date; until?: Date }

const inRange = (userId: string, range: Range) =>
  and(
    eq(generationTask.userId, userId),
    range.since && gte(generationTask.createdAt, range.since),
    range.until && lt(generationTask.createdAt, range.until)
  )

export type TaskFilter = Range & {
  query?: string
  model?: string
  state?: TaskRow["state"]
  limit?: number
  offset?: number
}

const contains = (words: string) => `%${words.replace(/[\\%_]/g, (char) => `\\${char}`)}%`

const matching = (userId: string, filter: TaskFilter) => {
  const query = filter.query?.trim() || undefined
  return and(
    inRange(userId, filter),
    filter.state ? eq(generationTask.state, filter.state) : undefined,
    filter.model ? eq(generationTask.model, filter.model) : undefined,
    query
      ? or(
          sql`${generationTask.prompt} like ${contains(query)} escape '\\'`,
          eq(generationTask.id, query)
        )
      : undefined
  )
}

export const listTasks = (userId: string, filter: TaskFilter) =>
  db
    .select()
    .from(generationTask)
    .where(matching(userId, filter))
    .orderBy(desc(generationTask.createdAt))
    .limit(Math.min(filter.limit ?? 20, 200))
    .offset(filter.offset ?? 0)

export const countTasks = (userId: string, filter: TaskFilter) =>
  db.select({ n: count() }).from(generationTask).where(matching(userId, filter))

const day = sql<string>`strftime('%Y-%m-%d', ${generationTask.createdAt} / 1000, 'unixepoch')`
const hour = sql<string>`strftime('%Y-%m-%dT%H:00:00Z', ${generationTask.createdAt} / 1000, 'unixepoch')`

const costColumns = {
  tasks: count(),
  succeeded: sql<number>`sum(case when ${generationTask.state} = 'succeeded' then 1 else 0 end)`,
  failed: sql<number>`sum(case when ${generationTask.state} = 'failed' then 1 else 0 end)`,
  open: sql<number>`sum(case when ${generationTask.state} in ('queued','running','confirming') then 1 else 0 end)`,
  quotedUsd: sum(generationTask.quoteUsd).mapWith(Number),
  costUsd: sum(generationTask.costUsd).mapWith(Number),
  unpricedTasks: sql<number>`sum(case when ${generationTask.quoteUsd} is null then 1 else 0 end)`,
  possiblyBilledRuns: sum(generationTask.lostRuns).mapWith(Number),
}

export type CostTotals = {
  tasks: number
  succeeded: number
  failed: number
  open: number
  quotedUsd: number
  costUsd: number
  unpricedTasks: number
  possiblyBilledRuns: number
}

export type Bucket = "hour" | "day"

const BUCKET = { hour, day }

export const seriesQuery = (userId: string, range: Range, unit: Bucket) =>
  db
    .select({
      bucket: BUCKET[unit],
      tasks: count(),
      failed: costColumns.failed,
      costUsd: costColumns.costUsd,
    })
    .from(generationTask)
    .where(inRange(userId, range))
    .groupBy(BUCKET[unit])
    .orderBy(BUCKET[unit])

export const modelsUsedQuery = (userId: string) =>
  db
    .selectDistinct({ model: generationTask.model })
    .from(generationTask)
    .where(eq(generationTask.userId, userId))

export const costByModelQuery = (userId: string, range: Range) =>
  db
    .select({ model: generationTask.model, ...costColumns })
    .from(generationTask)
    .where(inRange(userId, range))
    .groupBy(generationTask.model)
    .orderBy(desc(sum(generationTask.costUsd)))

const costByDayQuery = (userId: string, range: Range) =>
  db
    .select({ day, ...costColumns })
    .from(generationTask)
    .where(inRange(userId, range))
    .groupBy(day)
    .orderBy(desc(day))

export function summarizeCostRows(rows: CostTotals[]): CostTotals {
  const totals: CostTotals = {
    tasks: 0,
    succeeded: 0,
    failed: 0,
    open: 0,
    quotedUsd: 0,
    costUsd: 0,
    unpricedTasks: 0,
    possiblyBilledRuns: 0,
  }
  for (const row of rows) {
    totals.tasks += row.tasks
    totals.succeeded += row.succeeded ?? 0
    totals.failed += row.failed ?? 0
    totals.open += row.open ?? 0
    totals.quotedUsd += row.quotedUsd ?? 0
    totals.costUsd += row.costUsd ?? 0
    totals.unpricedTasks += row.unpricedTasks ?? 0
    totals.possiblyBilledRuns += row.possiblyBilledRuns ?? 0
  }
  return totals
}

const COST_ROWS = { model: costByModelQuery, day: costByDayQuery }

export async function costReport(userId: string, range: Range, by: keyof typeof COST_ROWS) {
  const rows = await COST_ROWS[by](userId, range)
  return {
    currency: "USD",
    basis: COST_BASIS,
    since: range.since?.toISOString() ?? null,
    until: range.until?.toISOString() ?? null,
    totals: summarizeCostRows(rows),
    by,
    rows,
  }
}
