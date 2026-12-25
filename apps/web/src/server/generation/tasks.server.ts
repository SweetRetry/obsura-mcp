import { generationTask } from "@db/schema"
import {
  apiModelOf,
  costOf,
  inputsOf,
  maxRunsOf,
  type Model,
  modelOf,
  models,
  type Params,
  type Quote,
  quoteOf,
  type Reference,
  type ResolvedInput,
  resolveInput,
  type Usage,
} from "@workspace/model-providers"
import { and, asc, db, eq, inArray } from "void/db"
import { queues } from "void/queues"
import { storage } from "void/storage"

import { isOpen } from "@/lib/task-states"

import { runInBackground } from "../edge-cache.server"
import { warn } from "../log.server"
import { pollRun, submitRun } from "./provider.server"
import {
  deliveredOf,
  filesOf,
  outputCountOf,
  outputIdOfUrl,
  outputKey,
  producerOf,
  type Run,
  runOf,
} from "./runs.server"
import { isOn, type Off, offOf } from "./switches.server"

export type TaskRow = typeof generationTask.$inferSelect

const QUEUE_LIMIT_MS = 10 * 60_000
const SYNC_LOST_MS = 10 * 60_000
const CONFIRM_MS = 24 * 3_600_000
const CONNECTIONS_PER_INVOCATION = 6
const CRON_CONCURRENCY = 4

export const catalogModelOf = (key: string): Model | undefined =>
  modelOf(key) ?? models.find((model) => model.name === key)

export type SubmitInput = {
  model: string
  prompt: string
  params?: Partial<Params>
  references?: Reference[]
  questions?: unknown
  runs?: number
  clientKey?: string
}

export type CheckedTask = {
  model: Model
  runs: number
  resolved: ResolvedInput
  quote: Quote
}

export type Submitted = { ok: TaskRow } | { refused: string }

export function checkTaskWithOff(input: SubmitInput, off: Off): { refused: string } | CheckedTask {
  const model = catalogModelOf(input.model)
  if (!model) return { refused: `Unknown model "${input.model}". Call list_models.` }
  if (!isOn(off, model))
    return { refused: `${model.name} is turned off. Call list_models for the models that are on.` }
  const runs = input.runs ?? 1
  const maxRuns = maxRunsOf(model)
  if (!Number.isInteger(runs) || runs < 1 || runs > maxRuns)
    return { refused: `runs must be a whole number from 1 to ${maxRuns} for ${model.name}.` }
  const resolved = resolveInput(model, {
    prompt: input.prompt,
    params: input.params,
    references: input.references,
    questions: input.questions,
  })
  if (!resolved.ok)
    return { refused: resolved.issues.map((issue) => `${issue.path} ${issue.message}`).join("; ") }
  return {
    model,
    runs,
    resolved: resolved.value,
    quote: quoteOf(model, resolved.value.params, runs, inputsOf(resolved.value.references)),
  }
}

export const tasksByClientKeysQuery = (userId: string, clientKeys: string[]) =>
  db
    .select()
    .from(generationTask)
    .where(and(eq(generationTask.userId, userId), inArray(generationTask.clientKey, clientKeys)))

async function tasksByClientKeys(userId: string, clientKeys: string[]) {
  const unique = [...new Set(clientKeys)]
  if (!unique.length) return new Map<string, TaskRow>()
  const rows = await tasksByClientKeysQuery(userId, unique)
  const map = new Map<string, TaskRow>()
  for (const row of rows) {
    if (row.clientKey !== null) map.set(row.clientKey, row)
  }
  return map
}

export async function checkContinuation(
  userId: string,
  model: Model,
  references: readonly Reference[]
): Promise<{ ok: true; session?: string } | { ok: false; reason: string }> {
  const source = references.find((reference) => reference.role === "continue")
  if (!source) return { ok: true }
  const fileId = outputIdOfUrl(source.url)
  if (!fileId) return { ok: false, reason: "continue reference must be an Obsura output URL." }
  const producerId = await producerOf(source.url)
  if (!producerId)
    return { ok: false, reason: "continue reference does not match a stored output." }
  const parent = await taskOf(producerId)
  if (!parent || parent.userId !== userId)
    return { ok: false, reason: "continue reference does not belong to you." }
  const parentModel = catalogModelOf(parent.model)
  if (!parentModel || apiModelOf(parentModel) !== apiModelOf(model))
    return {
      ok: false,
      reason: `continue reference came from ${parent.model}, not ${model.name}.`,
    }
  const file = filesOf(parent.runStates).find((entry) => entry.id === fileId)
  if (!file?.session)
    return { ok: false, reason: "continue reference has no saved provider session." }
  return { ok: true, session: file.session }
}

export async function submitTasks(
  owner: { userId: string; clientId: string | null },
  inputs: SubmitInput[],
  preloaded?: { off?: Off; existing?: Map<string, TaskRow> }
): Promise<Submitted[]> {
  const keys = inputs.flatMap((input) => (input.clientKey ? [input.clientKey] : []))
  const existing =
    preloaded?.existing ?? (keys.length ? await tasksByClientKeys(owner.userId, keys) : new Map())
  const off = preloaded?.off ?? (await offOf())

  const results: (Submitted | undefined)[] = new Array(inputs.length)
  const pending: { index: number; input: SubmitInput; checked: CheckedTask; id: string }[] = []

  for (let i = 0; i < inputs.length; i++) {
    const input = inputs[i]!
    const retried = input.clientKey ? existing.get(input.clientKey) : undefined
    if (retried) {
      results[i] = { ok: retried }
      continue
    }
    const checked = checkTaskWithOff(input, off)
    if ("refused" in checked) {
      results[i] = checked
      continue
    }
    const continuation = await checkContinuation(
      owner.userId,
      checked.model,
      checked.resolved.references
    )
    if (!continuation.ok) {
      results[i] = { refused: continuation.reason }
      continue
    }
    pending.push({ index: i, input, checked, id: crypto.randomUUID() })
  }

  if (pending.length) {
    const inserted = await db
      .insert(generationTask)
      .values(
        pending.map(({ id, input, checked: { model, runs, resolved, quote } }) => ({
          id,
          userId: owner.userId,
          clientId: owner.clientId,
          clientKey: input.clientKey ?? null,
          model: model.id,
          provider: model.provider,
          modality: model.modality,
          prompt: resolved.prompt,
          params: resolved.params,
          references: [...resolved.references],
          questions: resolved.questions ?? null,
          runs,
          state: "queued" as const,
          quoteUsd: quote.usd,
          price: quote.price,
        }))
      )
      .onConflictDoNothing()
      .returning()

    const byId = new Map(inserted.map((row) => [row.id, row]))
    const conflictedKeys: string[] = []
    for (const item of pending) {
      const row = byId.get(item.id)
      if (row) results[item.index] = { ok: row }
      else if (item.input.clientKey) conflictedKeys.push(item.input.clientKey)
    }

    if (conflictedKeys.length) {
      const raced = await tasksByClientKeys(owner.userId, conflictedKeys)
      for (const item of pending) {
        if (results[item.index]) continue
        const found = item.input.clientKey ? raced.get(item.input.clientKey) : undefined
        if (found) results[item.index] = { ok: found }
      }
    }
  }

  return results.map((result) => result ?? { refused: "Could not record task." })
}

const startInDev = (taskIds: string[]) =>
  runInBackground(
    startTasks(taskIds).catch((error: unknown) =>
      warn("task.start_failed", { tasks: taskIds, error: String(error) })
    )
  )

export async function enqueueTasks(tasks: TaskRow[]): Promise<void> {
  const messages: { taskIds: string[]; runs: number }[] = []
  for (const task of tasks) {
    if (task.state !== "queued") continue
    const open = messages.at(-1)
    if (open && open.runs + task.runs <= CONNECTIONS_PER_INVOCATION) {
      open.taskIds.push(task.id)
      open.runs += task.runs
    } else messages.push({ taskIds: [task.id], runs: task.runs })
  }
  if (import.meta.env.DEV) {
    for (const { taskIds } of messages) startInDev(taskIds)
    return
  }
  await Promise.all(messages.map(({ taskIds }) => queues.generations.send({ taskIds })))
}

export const taskOf = async (id: string) =>
  (await db.select().from(generationTask).where(eq(generationTask.id, id)))[0]

export async function tasksOf(ids: string[]): Promise<(TaskRow | undefined)[]> {
  const unique = [...new Set(ids)]
  if (!unique.length) return []
  const rows = await db.select().from(generationTask).where(inArray(generationTask.id, unique))
  const byId = new Map(rows.map((row) => [row.id, row]))
  return ids.map((id) => byId.get(id))
}

const resolved = (run: Run) => "stored" in run || "answers" in run || "failed" in run

const storedIdsOf = (runs: Run[]) => filesOf(runs).map((file) => file.id)

const unchangedSince = (task: TaskRow) =>
  and(
    eq(generationTask.id, task.id),
    eq(generationTask.state, task.state),
    eq(generationTask.runStates, task.runStates)
  )

async function lostRace(task: TaskRow, runs: Run[]): Promise<TaskRow> {
  const known = new Set(storedIdsOf(task.runStates))
  const fresh = storedIdsOf(runs).filter((id) => !known.has(id))
  await Promise.all(fresh.map((id) => storage.delete(outputKey(id))))
  return (await taskOf(task.id)) ?? task
}

async function runClaimedTask(task: TaskRow, now: Date): Promise<void> {
  const model = catalogModelOf(task.model)
  if (!model) {
    await end(task, "The model left the catalog.", now)
    return
  }
  const references = task.references as Reference[]
  const continuation = await checkContinuation(task.userId, model, references)
  if (!continuation.ok) {
    await end(task, continuation.reason, new Date())
    return
  }
  const input: ResolvedInput = {
    prompt: task.prompt,
    params: task.params as Partial<Params>,
    references,
    ...(continuation.session && { continuation: continuation.session }),
    ...(task.questions && { questions: task.questions }),
  }
  const sent = await Promise.all(
    Array.from({ length: task.runs }, () => submitRun(model, input, task.id))
  )
  const runs = await Promise.all(sent.map((item) => runOf(task.id, item)))
  await next(task, model, runs, new Date())
}

export async function startTasks(taskIds: string[]): Promise<void> {
  const unique = [...new Set(taskIds)]
  if (!unique.length) return
  const now = new Date()
  const claimed = await db
    .update(generationTask)
    .set({ state: "running", startedAt: now })
    .where(and(inArray(generationTask.id, unique), eq(generationTask.state, "queued")))
    .returning()
  if (!claimed.length) return
  const started = await Promise.allSettled(claimed.map((task) => runClaimedTask(task, now)))
  const errors = started.flatMap((task) => (task.status === "rejected" ? [task.reason] : []))
  if (errors.length) throw new AggregateError(errors, "Some tasks did not start.")
}

const settleWithin = <T>(work: Promise<T>, ms: number, fallback: T) =>
  Promise.race([work, new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))])

const REQUEST_BUDGET_MS = 2_500

export function advance(tasks: TaskRow[], pace: "request" | "cron"): Promise<TaskRow[]> {
  return Promise.all(
    tasks.map((task) => {
      if (!isOpen(task.state)) return task
      const work = advanceTask(task).catch((error: unknown) => {
        warn("task.advance_failed", { task: task.id, error: String(error) })
        return task
      })
      if (pace === "cron") return work
      runInBackground(work)
      return settleWithin(work, REQUEST_BUDGET_MS, task)
    })
  )
}

async function advanceTask(task: TaskRow, now = new Date()): Promise<TaskRow> {
  const model = catalogModelOf(task.model)
  if (!model) return end(task, "The model left the catalog.", now)

  if (task.state === "queued") {
    if (now.getTime() - task.createdAt.getTime() > QUEUE_LIMIT_MS)
      return end(task, "It never started within the queue limit.", now)
    return task
  }

  const runs = task.runStates
  if (!runs.length) {
    if (task.startedAt && now.getTime() - task.startedAt.getTime() > SYNC_LOST_MS)
      return next(
        task,
        model,
        Array.from({ length: task.runs }, () => ({ lost: "No answer" })),
        now
      )
    return task
  }
  const polled = await Promise.all(
    runs.map(async (run) => {
      if (!("pending" in run)) return run
      const sent = await pollRun(model, task.id, run.pending)
      return sent.state === "unknown" ? run : runOf(task.id, sent, run.pending)
    })
  )
  return next(task, model, polled, now)
}

async function next(task: TaskRow, model: Model, runs: Run[], now: Date): Promise<TaskRow> {
  const deadline =
    task.confirmUntil ?? (task.startedAt && new Date(task.startedAt.getTime() + CONFIRM_MS))
  const late = deadline !== null && now > deadline
  const final = runs.map((run): Run => ("lost" in run ? { failed: run.lost, billable: true } : run))
  if (final.every(resolved) || late) return settle(task, model, final, now)
  const confirming =
    task.state === "confirming" || runs.some((run) => "lost" in run || "undelivered" in run)
  const enteringConfirming = confirming && task.state !== "confirming"
  if (!enteringConfirming && JSON.stringify(runs) === JSON.stringify(task.runStates)) return task
  const [updated] = await db
    .update(generationTask)
    .set({
      runStates: runs,
      ...(enteringConfirming && {
        state: "confirming" as const,
        confirmUntil: new Date(now.getTime() + CONFIRM_MS),
      }),
    })
    .where(unchangedSince(task))
    .returning()
  return updated ?? lostRace(task, runs)
}

async function settle(task: TaskRow, model: Model, runs: Run[], now: Date): Promise<TaskRow> {
  const delivered = deliveredOf(runs)
  const billed = (unit: keyof Usage) => delivered.reduce((sum, run) => sum + (run[unit] ?? 0), 0)
  const tokens = billed("tokens")
  const seconds = billed("seconds")
  const outputs = delivered.reduce((sum, run) => sum + outputCountOf(run), 0)
  const failures = runs.flatMap((run) =>
    "failed" in run
      ? [run.failed]
      : "pending" in run
        ? [run.undelivered ?? "No result within 24 hours"]
        : []
  )
  const billable = runs.filter((run) => "billable" in run || "pending" in run).length
  const state =
    delivered.length === 0 ? "failed" : delivered.length < task.runs ? "partial" : "succeeded"
  const [settled] = await db
    .update(generationTask)
    .set({
      state,
      finishedAt: now,
      runStates: runs,
      costUsd: costOf(
        model,
        task.params as Partial<Params>,
        {
          runs: delivered.length,
          outputs,
          ...(tokens && { tokens }),
          ...(seconds && { seconds }),
        },
        inputsOf((task.references ?? []) as Reference[])
      ),
      tokens: tokens || null,
      lostRuns: billable,
      failure: failures.length
        ? state === "failed"
          ? failures[0]!
          : `${failures.length} of ${task.runs} runs failed: ${failures[0]}`
        : null,
    })
    .where(unchangedSince(task))
    .returning()
  return settled ?? lostRace(task, runs)
}

async function end(task: TaskRow, failure: string, now: Date): Promise<TaskRow> {
  const [ended] = await db
    .update(generationTask)
    .set({ state: "failed", failure, finishedAt: now, costUsd: 0 })
    .where(and(eq(generationTask.id, task.id), eq(generationTask.state, task.state)))
    .returning()
  return ended ?? (await taskOf(task.id)) ?? task
}

export async function advanceDue() {
  const due = await db
    .select()
    .from(generationTask)
    .where(inArray(generationTask.state, ["queued", "running", "confirming"]))
    .orderBy(asc(generationTask.createdAt))
    .limit(50)
  let cursor = 0
  const workers = Array.from({ length: Math.min(CRON_CONCURRENCY, due.length) }, async () => {
    while (cursor < due.length) await advance([due[cursor++]!], "cron")
  })
  await Promise.all(workers)
}
