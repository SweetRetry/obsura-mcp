import {
  assetGuideOf,
  assetGuides,
  type Model,
  models,
  type Quote,
} from "@workspace/model-providers"
import {
  type CallToolResult,
  type ClientCapabilities,
  type ElicitRequestFormParams,
  inputRequired,
  inputResponse,
  McpServer,
  ProtocolError,
  ProtocolErrorCode,
  ResourceTemplate,
  type ServerContext,
} from "@modelcontextprotocol/server"
import { db } from "void/db"
import { z } from "zod"

import { isOpen } from "@/lib/task-states"

import {
  advance,
  checkContinuation,
  checkTaskWithOff,
  enqueueTasks,
  catalogModelOf,
  submitTasks,
  tasksByClientKeysQuery,
  tasksOf,
  type TaskRow,
} from "./generation/tasks.server"
import { type Approval, approvalOf, GRANT_USD } from "./generation/approval"
import { grantSpend, spendingOf } from "./generation/approval.server"
import { isOn, offOf, switchedOffQuery, toOff } from "./generation/switches.server"
import { costReport, listTasks, taskView, type TaskView } from "./generation/views.server"
import { cardsOf, indexEntryOf, toJson } from "./model-cards"

export type Caller = { userId: string; clientId: string | null }

const POLL_MS = 4_000
const MAX_WAIT_S = 45
const MAX_BATCH = 6

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type Report = (message: string) => void

function reporterOf(ctx: ServerContext): Report {
  const progressToken = ctx.mcpReq._meta?.progressToken
  if (progressToken === undefined) return () => {}
  let progress = 0
  return (message) => {
    progress += 1
    void ctx.mcpReq
      .notify({ method: "notifications/progress", params: { progressToken, progress, message } })
      .catch(() => {})
  }
}

async function waitForBatch(
  initial: TaskRow[],
  seconds: number,
  ctx: ServerContext,
  report: Report
): Promise<TaskRow[]> {
  const deadline = Date.now() + Math.min(seconds, MAX_WAIT_S) * 1000
  let current = initial
  while (Date.now() + POLL_MS < deadline && current.some((task) => isOpen(task.state))) {
    await sleep(POLL_MS)
    if (ctx.mcpReq.signal.aborted) break
    const open = new Set(current.filter((task) => isOpen(task.state)).map((task) => task.id))
    const fresh = await tasksOf([...open])
    const byId = new Map(fresh.flatMap((task) => (task ? [[task.id, task]] : [])))
    current = await advance(
      current.map((task) => byId.get(task.id) ?? task),
      "request"
    )
    for (const task of current) if (open.has(task.id)) report(`Task ${task.id} is ${task.state}.`)
  }
  return current
}

const taskResult = (view: TaskView) => ({
  id: view.id,
  state: view.state,
  model: view.model,
  outputs: view.outputs.map(({ bytes: _, ...output }) => output),
  answers: view.answers ?? undefined,
  failure: view.failure ?? undefined,
  quoteUsd: view.quoteUsd ?? undefined,
  costUsd: view.costUsd ?? undefined,
  possiblyBilledRuns: view.possiblyBilledRuns || undefined,
})

const PROMPT_PREVIEW = 120

const taskSummary = (view: TaskView) => ({
  id: view.id,
  state: view.state,
  model: view.model,
  prompt:
    view.prompt.length > PROMPT_PREVIEW ? `${view.prompt.slice(0, PROMPT_PREVIEW)}…` : view.prompt,
  outputs: view.outputs.map((output) => output.url),
  failure: view.failure ?? undefined,
  costUsd: view.costUsd ?? undefined,
  createdAt: view.createdAt,
})

const taskDetail = (view: TaskView) => ({
  ...taskResult(view),
  prompt: view.prompt,
  params: view.params,
  references: view.references,
  questions: view.questions ?? undefined,
  runs: view.runs,
  createdAt: view.createdAt,
})

const json = (value: unknown) => ({ content: [{ type: "text" as const, text: toJson(value) }] })

function batchResult(results: (TaskView | { refused: string })[]) {
  const open = results.flatMap((result) =>
    "id" in result && isOpen(result.state) ? [result.id] : []
  )
  return json({
    tasks: results.map((result) => ("id" in result ? taskResult(result) : result)),
    note: open.length
      ? `Still running. Call get_tasks with task_ids ${JSON.stringify(open)} and wait_seconds ${MAX_WAIT_S} to collect them.`
      : undefined,
  })
}

const TASKS_EXTENSION = "io.modelcontextprotocol/tasks"
const TASK_POLL_MS = 5_000

function mcpTask(batch: TaskRow[]) {
  const times = batch.flatMap((task) =>
    [task.createdAt, task.startedAt, task.finishedAt].flatMap((at) => (at ? [at.getTime()] : []))
  )
  const handle = {
    taskId: batch.map((task) => task.id).join(","),
    createdAt: new Date(Math.min(...batch.map((task) => task.createdAt.getTime()))).toISOString(),
    lastUpdatedAt: new Date(Math.max(...times)).toISOString(),
    ttlMs: null,
    pollIntervalMs: TASK_POLL_MS,
  }
  const done = batch.filter((task) => !isOpen(task.state)).length
  if (done < batch.length)
    return {
      ...handle,
      status: "working" as const,
      statusMessage: `${done} of ${batch.length} tasks done.`,
    }
  const result = batchResult(batch.map((task) => taskView(task)))
  return { ...handle, status: "completed" as const, result: { resultType: "complete", ...result } }
}

const refused = (message: string) => ({
  content: [{ type: "text" as const, text: message }],
  isError: true,
})

function canConfirm(capabilities: ClientCapabilities | undefined) {
  const elicitation = capabilities?.elicitation
  return !!elicitation && (elicitation.form !== undefined || Object.keys(elicitation).length === 0)
}

type Checked = { model: Model; runs: number; quote: Quote }

function confirmation(batch: Checked[]) {
  const usd = ({ usd, price }: Quote) => {
    if (usd !== null) return `$${+usd.toFixed(4)}`
    return price ? `${price.amount} ${price.currency} per ${price.per}` : "price unknown"
  }
  const line = ({ model, runs, quote }: Checked) =>
    `${model.name} (${model.modality}), ${runs} ${runs === 1 ? "run" : "runs"}, ${usd(quote)}`
  if (batch.length === 1) return `Run ${line(batch[0]!)} at list price?`
  const known = batch.every(({ quote }) => quote.usd !== null)
  const total = batch.reduce((sum, { quote }) => sum + (quote.usd ?? 0), 0)
  return [
    `Run ${batch.length} tasks at list price?`,
    ...batch.map((task, i) => `${i + 1}. ${line(task)}`),
    known
      ? `Total $${+total.toFixed(4)}`
      : `Total at least $${+total.toFixed(4)} (some prices unknown)`,
  ].join("\n")
}

const GRANT_CHOICE = "hour"

const confirmSchema = (grantable: boolean): ElicitRequestFormParams["requestedSchema"] => ({
  type: "object",
  properties: grantable
    ? {
        approve: {
          type: "string",
          title: "Approve",
          oneOf: [
            { const: "once", title: "This batch only" },
            {
              const: GRANT_CHOICE,
              title: `This batch and anything this client sends in the next hour, up to $${GRANT_USD} in total`,
            },
          ],
          default: "once",
        },
      }
    : {},
})

function unconfirmable(approval: Extract<Approval, { approved: false }>, autoApproveUsd: number) {
  const why =
    approval.totalUsd === null
      ? "This batch has no fixed price, so the user must confirm it"
      : `This batch is quoted at $${+approval.totalUsd.toFixed(4)}, above the user's $${autoApproveUsd} auto-approve limit`
  return `Nothing was recorded. ${why}, and this client can't ask the user to confirm. The user can raise the limit on Obsura's Connect page.`
}

const INSTRUCTIONS =
  "Obsura runs models from several providers and logs every task with its cost. Most models make images, video or audio; decision models answer typed questions about an input with calibrated probabilities.\n1. list_models is a compact index of the models that are on: modality, capabilities and runUsd, the list price of one run at default params.\n2. Before running a model for the first time, call get_model for its card: the params schema, reference rules, questions schema for decision models, price and guide. Follow the guide over what you remember about the model. Several models can be read in one call. When an asset guide in get_model's guides fits what the user wants, read it in the same call: it works with any image model.\n3. run sends every task the user asked for in one call, up to 6. A batch above the user's auto-approve limit, or without a fixed price, asks the user to confirm its quote. Each run is billed, so keep runs at 1 unless asked for variations.\n4. get_tasks collects tasks still running, which video usually is. Output URLs are public: download an image to look at it before refining the prompt. A decision task returns its answers inline.\nAn operation such as editing a video or splitting an image into layers is its own model (a mode): find it in list_models by capability, not as a tool.\nlist_tasks searches earlier tasks; cost_report audits spend at list price."

const reference = z.object({
  url: z.url().describe("A public URL the provider can fetch."),
  role: z.enum(["reference", "first-frame", "last-frame", "mask", "continue"]).default("reference"),
  mime: z.string().describe("e.g. image/png, video/mp4, audio/mpeg, application/pdf"),
})

const isoDate = z
  .string()
  .describe("ISO 8601 date or datetime.")
  .pipe(z.iso.datetime({ offset: true }).or(z.iso.date()))
  .transform((value) => new Date(value))

const modelKey = z.string().describe("A model id or name from list_models.")

const TOOLS = {
  list_models: {
    title: "List models",
    description:
      "Compact index of the models that are on. get_model has each one's params, references, price and prompt guide.",
    inputSchema: z.object({
      modality: z.enum(["image", "video", "audio", "decision"]).optional(),
      capability: z.string().optional().describe("e.g. image-edit, first-frame, video-edit, score"),
    }),
    annotations: { readOnlyHint: true },
  },
  get_model: {
    title: "Get model cards",
    description:
      "Model cards: the params JSON Schema, reference rules, runs, price and prompt guide. Read before running a model for the first time. Also returns asset guides, for one kind of asset on any image model.",
    inputSchema: z.object({
      models: z.array(modelKey).max(MAX_BATCH).default([]),
      guides: z
        .array(z.enum(assetGuides.map((guide) => guide.id)))
        .default([])
        .describe(
          `Asset guides, for any image model. ${assetGuides.map(({ id, about }) => `${id}: ${about}.`).join(" ")}`
        ),
    }),
    annotations: { readOnlyHint: true },
  },
  run: {
    title: "Run models",
    description: [
      `Run 1 to ${MAX_BATCH} tasks in one call, each with its own model, prompt, params and references.`,
      "If any task is invalid nothing is recorded. A client_key per task makes a retry idempotent.",
      "Returns the tasks in order with their quotes and, once done, public output URLs or answers.",
    ].join(" "),
    inputSchema: z.object({
      tasks: z
        .array(
          z.object({
            model: modelKey,
            prompt: z.string().default(""),
            params: z
              .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
              .optional()
              .describe("Keys from the params schema of the model's card; the rest take defaults."),
            references: z.array(reference).max(70).optional(),
            questions: z
              .record(z.string(), z.unknown())
              .optional()
              .describe(
                "Decision models only: questions keyed by your own ids, shaped as the card's questions schema."
              ),
            runs: z.number().int().min(1).max(4).default(1),
            client_key: z.string().max(200).optional(),
          })
        )
        .min(1)
        .max(MAX_BATCH),
      wait_seconds: z
        .number()
        .min(0)
        .optional()
        .describe(
          `At most ${MAX_WAIT_S}. Default ${MAX_WAIT_S} when every task is image or audio, 0 when any is video.`
        ),
    }),
    annotations: { openWorldHint: true },
  },
  get_tasks: {
    title: "Get tasks",
    description:
      "State, outputs and cost of a batch of tasks. wait_seconds blocks until all finish or the time passes.",
    inputSchema: z.object({
      task_ids: z.array(z.string()).min(1).max(MAX_BATCH),
      wait_seconds: z.number().min(0).default(0).describe(`At most ${MAX_WAIT_S}.`),
    }),
    annotations: { readOnlyHint: true },
  },
  list_tasks: {
    title: "Search tasks",
    description:
      "Search the task log, newest first: state, output URLs, cost and the start of the prompt. detail adds the full prompt, params and references.",
    inputSchema: z.object({
      query: z.string().optional().describe("Words the prompt contains, or a task id."),
      model: z.string().optional().describe("A model id."),
      state: z
        .enum(["queued", "running", "confirming", "succeeded", "partial", "failed"])
        .optional(),
      since: isoDate.optional(),
      until: isoDate.optional(),
      limit: z.number().int().min(1).max(50).default(10),
      offset: z.number().int().min(0).default(0),
      detail: z.boolean().default(false),
    }),
    annotations: { readOnlyHint: true },
  },
  cost_report: {
    title: "Cost report",
    description:
      "Spend in USD at list price over a date range: totals and rows per model or per day, quoted against delivered, with runs the provider may have billed without delivering.",
    inputSchema: z.object({
      since: isoDate.optional(),
      until: isoDate.optional(),
      by: z.enum(["model", "day"]).default("model"),
    }),
    annotations: { readOnlyHint: true },
  },
}

const cardUri = (model: Model) => `obsura://models/${encodeURIComponent(model.id)}`

export function mcpServer(caller: Caller) {
  const server = new McpServer(
    { name: "obsura", version: "0.2.0" },
    { capabilities: { extensions: { [TASKS_EXTENSION]: {} } }, instructions: INSTRUCTIONS }
  )
  const takesTasks = () => !!server.server.getClientCapabilities()?.extensions?.[TASKS_EXTENSION]

  async function batchOf(ids: string[]) {
    if (ids.length > MAX_BATCH) return undefined
    const batch = await tasksOf(ids)
    return batch.every((task) => task?.userId === caller.userId) ? (batch as TaskRow[]) : undefined
  }

  const taskIdParams = { params: z.object({ taskId: z.string() }) }
  server.server.setRequestHandler("tasks/get", taskIdParams, async ({ taskId }) => {
    const ids = taskId.split(",")
    const batch = await batchOf(ids)
    if (!batch) throw new ProtocolError(ProtocolErrorCode.InvalidParams, "No such task.")
    return mcpTask(await advance(batch, "request"))
  })
  server.server.setRequestHandler("tasks/cancel", taskIdParams, async () => {
    throw new ProtocolError(
      ProtocolErrorCode.InvalidRequest,
      "A generation can't be cancelled: its provider is already running and billing it."
    )
  })

  const modelsOn = async () => {
    const off = await offOf()
    return models.filter((model) => isOn(off, model))
  }

  server.registerTool("list_models", TOOLS.list_models, async ({ modality, capability }) => {
    const on = await modelsOn()
    return json(
      on
        .filter((model) => !modality || model.modality === modality)
        .filter((model) => !capability || (model.capabilities as string[]).includes(capability))
        .map(indexEntryOf)
    )
  })

  server.registerTool("get_model", TOOLS.get_model, async (input) => {
    if (!input.models.length && !input.guides.length)
      return refused("Name at least one model or guide.")
    const picked = input.models.map((key) => ({ key, model: catalogModelOf(key) }))
    const unknown = picked.flatMap(({ key, model }) => (model ? [] : [`"${key}"`]))
    if (unknown.length) return refused(`Unknown model ${unknown.join(", ")}. Call list_models.`)
    const cards = cardsOf(picked.map(({ model }) => model!))
    const guides = input.guides.map((id) => assetGuideOf(id)!.text)
    return { content: [...cards, ...guides].map((text) => ({ type: "text" as const, text })) }
  })

  server.registerResource(
    "model-card",
    new ResourceTemplate("obsura://models/{id}", {
      list: async () => ({
        resources: (await modelsOn()).map((model) => ({
          uri: cardUri(model),
          name: model.id,
          title: `${model.name} card`,
          mimeType: "text/markdown",
        })),
      }),
    }),
    { title: "Model card", mimeType: "text/markdown" },
    async (uri, { id }) => {
      const model = catalogModelOf(decodeURIComponent(String(id)))
      if (!model) throw new ProtocolError(ProtocolErrorCode.InvalidParams, "No such model.")
      return {
        contents: [{ uri: uri.href, mimeType: "text/markdown", text: cardsOf([model])[0]! }],
      }
    }
  )

  async function approvalFor(batch: Checked[]) {
    const { autoApproveUsd, grants } = await spendingOf(caller.userId)
    const grant = grants.find((item) => item.clientId === caller.clientId) ?? null
    const quotes = batch.map(({ quote }) => quote.usd)
    return { ...approvalOf(quotes, autoApproveUsd, grant, new Date()), autoApproveUsd }
  }

  server.registerTool("run", TOOLS.run, async (input, ctx) => {
    const requests = input.tasks.map((task) => ({
      model: task.model,
      prompt: task.prompt,
      params: task.params as never,
      references: task.references,
      questions: task.questions,
      runs: task.runs,
      clientKey: task.client_key,
    }))
    const keys = requests.flatMap((request) => (request.clientKey ? [request.clientKey] : []))
    if (new Set(keys).size !== keys.length)
      return refused("Each task in a batch needs its own client_key.")

    const existing = new Map<string, TaskRow>()
    let offRows: Awaited<ReturnType<typeof switchedOffQuery>>
    if (keys.length) {
      const [switched, found] = await db.batch([
        switchedOffQuery(),
        tasksByClientKeysQuery(caller.userId, keys),
      ])
      offRows = switched
      for (const row of found) {
        if (row.clientKey !== null) existing.set(row.clientKey, row)
      }
    } else {
      offRows = await switchedOffQuery()
    }
    const off = toOff(offRows)

    const fresh = requests.flatMap((request, i) =>
      request.clientKey && existing.has(request.clientKey) ? [] : [{ request, n: i + 1 }]
    )
    const checked = fresh.map(({ request }) => checkTaskWithOff(request, off))
    const problems = checked.flatMap((result, i) =>
      "refused" in result ? [`Task ${fresh[i]!.n}: ${result.refused}`] : []
    )
    if (problems.length) return refused(`Nothing was recorded. ${problems.join(" ")}`)

    const continuations = await Promise.all(
      checked.map((result) =>
        "refused" in result
          ? { ok: true as const }
          : checkContinuation(caller.userId, result.model, result.resolved.references)
      )
    )
    const continuationProblems = continuations.flatMap((result, i) =>
      result.ok ? [] : [`Task ${fresh[i]!.n}: ${result.reason}`]
    )
    if (continuationProblems.length)
      return refused(`Nothing was recorded. ${continuationProblems.join(" ")}`)

    const approval = fresh.length
      ? await approvalFor(checked as Checked[])
      : { approved: true as const }
    if (!approval.approved) {
      if (!canConfirm(server.server.getClientCapabilities()))
        return refused(unconfirmable(approval, approval.autoApproveUsd))
      const grantTo = approval.grantable ? caller.clientId : null
      const answer = inputResponse(ctx.mcpReq.inputResponses, "confirm")
      if (answer.kind !== "elicit")
        return inputRequired({
          inputRequests: {
            confirm: inputRequired.elicit({
              message: confirmation(checked as Checked[]),
              requestedSchema: confirmSchema(grantTo !== null),
            }),
          },
        })
      if (answer.action === "decline")
        return refused("The user declined these generations. Do not retry them unless they ask.")
      if (answer.action !== "accept")
        return refused(
          `The confirmation was not answered (${answer.action}): the client closed it without showing a choice. Ask the user before retrying.`
        )
      if (grantTo && answer.content?.approve === GRANT_CHOICE)
        await grantSpend(caller.userId, grantTo)
    }

    const submitted = await submitTasks(caller, requests, { off, existing })
    const accepted = submitted.flatMap((result) => ("ok" in result ? [result.ok] : []))
    await enqueueTasks(accepted)
    if (
      takesTasks() &&
      accepted.length === submitted.length &&
      accepted.some((task) => isOpen(task.state))
    )
      return { resultType: "task", ...mcpTask(accepted) } as unknown as CallToolResult
    const anyVideo = accepted.some((task) => task.modality === "video")
    const wait = input.wait_seconds ?? (anyVideo ? 0 : MAX_WAIT_S)
    const report = reporterOf(ctx)
    const waited = wait > 0 ? await waitForBatch(accepted, wait, ctx, report) : accepted
    const byId = new Map(waited.map((task) => [task.id, task]))
    const results = submitted.map((result, i) => {
      if ("refused" in result) return { refused: `Task ${i + 1}: ${result.refused}` }
      return taskView(byId.get(result.ok.id) ?? result.ok)
    })
    return batchResult(results)
  })

  server.registerTool("get_tasks", TOOLS.get_tasks, async ({ task_ids, wait_seconds }, ctx) => {
    const batch = await batchOf(task_ids)
    if (!batch) return refused("No such task.")
    const report = reporterOf(ctx)
    const advanced = await advance(batch, "request")
    const finalBatch =
      wait_seconds > 0 && advanced.some((task) => isOpen(task.state))
        ? await waitForBatch(advanced, wait_seconds, ctx, report)
        : advanced
    return batchResult(finalBatch.map((task) => taskView(task)))
  })

  server.registerTool(
    "list_tasks",
    TOOLS.list_tasks,
    async ({ limit, offset, detail, ...filter }) => {
      const rows = await listTasks(caller.userId, { ...filter, offset, limit: limit + 1 })
      return json({
        tasks: rows
          .slice(0, limit)
          .map((row) => (detail ? taskDetail : taskSummary)(taskView(row))),
        next_offset: rows.length > limit ? offset + limit : undefined,
      })
    }
  )

  server.registerTool("cost_report", TOOLS.cost_report, async ({ by, ...range }) =>
    json(await costReport(caller.userId, range, by))
  )

  return server
}

export const toolsOf = () =>
  Object.entries(TOOLS).map(([name, { title, description }]) => ({ name, title, description }))
