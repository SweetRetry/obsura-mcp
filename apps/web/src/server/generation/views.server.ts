import { generationTask } from "@db/schema"
import { and, count, db, desc, eq, gte, lt, lte, or, sql, sum } from "void/db"

import type { OutputMedia } from "@/lib/output-media"

import { answersOf, deletedCountOf, filesOf, outputUrl, type Stored } from "./runs.server"
import type { TaskRow } from "./tasks.server"

export const COST_BASIS =
  "Catalog list prices; CNY converted at the pinned rate. Not a provider invoice."

const outputView = (file: Stored) => ({
  url: outputUrl(file),
  mime: file.mime,
  bytes: file.bytes,
  width: file.width,
  height: file.height,
  durationMs: file.durationMs,
  layer: file.layer,
  ...(file.text && { text: file.text }),
})

export function taskView(task: TaskRow) {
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
    pendingRuns: task.runStates.filter((run) => "pending" in run).length,
    outputs: filesOf(task.runStates).map(outputView),
    deletedOutputs: deletedCountOf(task.runStates),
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
    .orderBy(desc(generationTask.createdAt), generationTask.id)
    .limit(Math.min(filter.limit ?? 20, 200))
    .offset(filter.offset ?? 0)

export const countTasks = (userId: string, filter: TaskFilter) =>
  db.select({ n: count() }).from(generationTask).where(matching(userId, filter))

export type OutputCursor = { createdAt: number; taskId: string; run: number; file: number }

export type OutputFilter = Omit<TaskFilter, "state" | "offset"> & {
  ids?: string[]
  media?: OutputMedia
  after?: OutputCursor
}

const eachRun = sql`json_each(${generationTask.runStates}) as each_run`
const eachFile = sql`json_each(each_run.value, '$.stored') as each_file`
const notDeleted = sql`each_file.value ->> '$.deleted' is null`
const storedFile = sql`each_file.value`.mapWith((json: string) => JSON.parse(json) as Stored)

const afterCursor = ({ createdAt, taskId, run, file }: OutputCursor) => {
  const at = new Date(createdAt)
  return and(
    lte(generationTask.createdAt, at),
    or(
      lt(generationTask.createdAt, at),
      sql`(${generationTask.id}, each_run.key, each_file.key) > (${taskId}, ${run}, ${file})`
    )
  )
}

const matchingOutputs = (userId: string, { ids, media, after, ...filter }: OutputFilter) =>
  and(
    matching(userId, filter),
    notDeleted,
    after && afterCursor(after),
    ids && sql`each_file.value ->> '$.id' in (select value from json_each(${JSON.stringify(ids)}))`,
    media ? sql`each_file.value ->> '$.mime' like ${`${media}/%`}` : undefined
  )

export const listOutputs = (userId: string, filter: OutputFilter) =>
  db
    .select({
      taskId: generationTask.id,
      model: generationTask.model,
      prompt: generationTask.prompt,
      createdAt: generationTask.createdAt,
      run: sql<number>`each_run.key`.as("run"),
      position: sql<number>`each_file.key`.as("position"),
      file: storedFile.as("file"),
    })
    .from(generationTask)
    .innerJoin(eachRun, sql`true`)
    .innerJoin(eachFile, sql`true`)
    .where(matchingOutputs(userId, filter))
    .orderBy(
      desc(generationTask.createdAt),
      generationTask.id,
      sql`each_run.key`,
      sql`each_file.key`
    )
    .limit(filter.limit ?? 1)

export const countOutputs = (userId: string, filter: OutputFilter) =>
  db
    .select({ n: count() })
    .from(generationTask)
    .innerJoin(eachRun, sql`true`)
    .innerJoin(eachFile, sql`true`)
    .where(matchingOutputs(userId, filter))

export const modelsDeliveredQuery = (userId: string) =>
  db
    .selectDistinct({ model: generationTask.model })
    .from(generationTask)
    .innerJoin(eachRun, sql`true`)
    .innerJoin(eachFile, sql`true`)
    .where(and(eq(generationTask.userId, userId), notDeleted))

type OutputRow = Awaited<ReturnType<typeof listOutputs>>[number]

export const assetView = ({ taskId, model, prompt, createdAt, file }: OutputRow) => ({
  id: file.id,
  taskId,
  model,
  prompt,
  createdAt: createdAt.toISOString(),
  output: outputView(file),
})

export const outputCursor = (row: OutputRow): OutputCursor => ({
  createdAt: row.createdAt.getTime(),
  taskId: row.taskId,
  run: row.run,
  file: row.position,
})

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
