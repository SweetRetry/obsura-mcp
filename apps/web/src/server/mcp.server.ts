import {
  ASPECT_RATIOS,
  controlsOf,
  models,
  type MediaModel,
  type Pricing,
  type Quote,
} from "@workspace/model-providers"
import {
  type ClientCapabilities,
  createMcpHandler,
  inputRequired,
  inputResponse,
  McpServer,
  ProtocolError,
  ProtocolErrorCode,
  type CallToolResult,
  type ServerContext,
} from "@modelcontextprotocol/server"
import env from "@env"
import { db } from "void/db"
import { z } from "zod"

import { previewOf } from "./generation/preview.server"
import { outputUrl, storedOf } from "./generation/runs.server"
import {
  advanceTaskRow,
  checkTaskWithOff,
  enqueueTasks,
  mediaModelOf,
  submitTasks,
  taskOf,
  tasksByClientKeysQuery,
  tasksOf,
  type TaskRow,
} from "./generation/tasks.server"
import { isOn, offOf, switchedOffQuery, toOff } from "./generation/switches.server"
import { costReport, listTasks, taskView, type TaskView } from "./generation/views.server"

export type Caller = { userId: string; clientId: string | null }

const FINAL = new Set(["succeeded", "partial", "failed"])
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
  const current = [...initial]
  while (!ctx.mcpReq.signal.aborted && Date.now() + POLL_MS < deadline) {
    const openIndices: number[] = []
    for (let i = 0; i < current.length; i++) {
      if (!FINAL.has(current[i]!.state)) openIndices.push(i)
    }
    if (!openIndices.length) break
    await sleep(POLL_MS)
    if (ctx.mcpReq.signal.aborted) break
    const fresh = await tasksOf(openIndices.map((i) => current[i]!.id))
    const advanced = await Promise.all(
      openIndices.map(async (index, j) => {
        const row = fresh[j] ?? current[index]!
        return advanceTaskRow(row)
      })
    )
    for (let j = 0; j < openIndices.length; j++) {
      const updated = advanced[j]!
      current[openIndices[j]!] = updated
      report(`Task ${updated.id} is ${updated.state}.`)
    }
  }
  return current
}

const taskResult = (view: TaskView) => ({
  id: view.id,
  state: view.state,
  model: view.model,
  outputs: view.outputs.map(({ bytes: _, ...output }) => output),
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
  runs: view.runs,
  createdAt: view.createdAt,
})

const jsonText = (value: unknown) => ({ type: "text" as const, text: JSON.stringify(value) })

const rounded = (_: string, field: unknown) =>
  typeof field === "number" ? +field.toFixed(4) : field

function batchResult(results: (TaskView | { refused: string })[]) {
  const open = results.flatMap((result) =>
    "id" in result && !FINAL.has(result.state) ? [result.id] : []
  )
  const body = {
    tasks: results.map((result) => ("id" in result ? taskResult(result) : result)),
    note: open.length
      ? `Still running. Call get_task with task_ids ${JSON.stringify(open)} and wait_seconds ${MAX_WAIT_S} to collect them.`
      : undefined,
  }
  return {
    content: [
      jsonText(body),
      ...results.flatMap((result, i) =>
        "id" in result ? outputLinks(result, results.length > 1 ? `task-${i + 1}-` : "") : []
      ),
    ],
    structuredContent: body,
  }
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
  const done = batch.filter((task) => FINAL.has(task.state)).length
  if (done < batch.length)
    return {
      ...handle,
      status: "working" as const,
      statusMessage: `${done} of ${batch.length} tasks done.`,
    }
  const result = batchResult(batch.map((task) => taskView(task)))
  return { ...handle, status: "completed" as const, result: { resultType: "complete", ...result } }
}

const outputLinks = (view: TaskView, prefix = "") =>
  view.outputs.map((output, index) => ({
    type: "resource_link" as const,
    uri: output.url,
    name: `${prefix}${view.modality}-${index + 1}`,
    mimeType: output.mime,
  }))

const refused = (message: string) => ({
  content: [{ type: "text" as const, text: message }],
  isError: true,
})

function canConfirm(capabilities: ClientCapabilities | undefined) {
  const elicitation = capabilities?.elicitation
  return !!elicitation && (elicitation.form !== undefined || Object.keys(elicitation).length === 0)
}

type Checked = { model: MediaModel; runs: number; quote: Quote }

function confirmation(batch: Checked[]) {
  const usd = ({ usd, price }: Quote) => {
    if (usd !== null) return `$${+usd.toFixed(4)}`
    return price ? `${price.amount} ${price.currency} per ${price.per}` : "price unknown"
  }
  const line = ({ model, runs, quote }: Checked) =>
    `${model.name} (${model.modality}), ${runs} ${runs === 1 ? "run" : "runs"}, ${usd(quote)}`
  if (batch.length === 1) return `Generate ${line(batch[0]!)} at list price?`
  const known = batch.every(({ quote }) => quote.usd !== null)
  const total = batch.reduce((sum, { quote }) => sum + (quote.usd ?? 0), 0)
  return [
    `Generate ${batch.length} tasks at list price?`,
    ...batch.map((task, i) => `${i + 1}. ${line(task)}`),
    known
      ? `Total $${+total.toFixed(4)}`
      : `Total at least $${+total.toFixed(4)} (some prices unknown)`,
  ].join("\n")
}

const params = z
  .object({
    aspectRatio: z.enum([...ASPECT_RATIOS, "adaptive"]),
    resolution: z.string(),
    quality: z.string(),
    complexity: z.string(),
    count: z.number(),
    duration: z.number(),
    audio: z.boolean(),
    lastFrame: z.boolean(),
    watermark: z.boolean(),
    transparent: z.boolean(),
    layers: z.number(),
    textRecognition: z.boolean(),
  })
  .partial()
  .describe("Controls the model offers; list_models shows each model's options and defaults.")

const reference = z.object({
  url: z.url().describe("A public URL the provider can fetch."),
  role: z.enum(["reference", "first-frame", "last-frame", "mask"]).default("reference"),
  mime: z.string().describe("e.g. image/png, image/jpeg, video/mp4"),
})

function priceView(price: Pricing) {
  const { per, rates, videoIn, referenceImage } = price
  return { per, rates, videoIn, referenceImage }
}

const guideUri = (model: MediaModel) => `obsura://guides/${model.id}`

const isoDate = z
  .string()
  .describe("ISO 8601 date or datetime.")
  .pipe(z.iso.datetime({ offset: true }).or(z.iso.date()))
  .transform((value) => new Date(value))

export function mcpServer(caller: Caller) {
  const server = new McpServer(
    { name: "obsura", version: "0.1.0" },
    { capabilities: { extensions: { [TASKS_EXTENSION]: {} } } }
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
    const updated = await Promise.all(
      batch.map((task) => (FINAL.has(task.state) ? Promise.resolve(task) : advanceTaskRow(task)))
    )
    return mcpTask(updated)
  })
  server.server.setRequestHandler("tasks/cancel", taskIdParams, async () => {
    throw new ProtocolError(
      ProtocolErrorCode.InvalidRequest,
      "A generation can't be cancelled: its provider is already running and billing it."
    )
  })

  server.registerTool(
    "list_models",
    {
      title: "List models",
      description: [
        "Image, video and audio generation models: id, capabilities, controls with their options and defaults,",
        "and list price. A model with a guide takes its syntax in the prompt: call get_model_guide before",
        "writing for it, and follow the guide over what you remember about the model.",
      ].join(" "),
      inputSchema: z.object({ modality: z.enum(["image", "video", "audio"]).optional() }),
      annotations: { readOnlyHint: true },
    },
    async ({ modality }) => {
      const off = await offOf()
      const list = models
        .filter((model) => (!modality || model.modality === modality) && isOn(off, model))
        .map((model) => ({
          id: model.id,
          name: model.name,
          provider: model.provider,
          modality: model.modality,
          capabilities: model.capabilities,
          controls: controlsOf(model.params).map(({ label: _, widget: __, ...control }) => control),
          maxReferences: model.maxReferences,
          outputsPerRun: model.outputsPerRun,
          guide: model.guide && guideUri(model),
          price: model.price && priceView(model.price),
        }))
      return { content: [{ type: "text", text: JSON.stringify(list) }] }
    }
  )

  server.registerTool(
    "get_model_guide",
    {
      title: "Get model guide",
      description: [
        "The prompt-writing guide of a model that list_models marks with a guide: its current version,",
        "prompt syntax and parameters. Read it before the first generate call for that model.",
      ].join(" "),
      inputSchema: z.object({ model: z.string().describe("A model id or name from list_models.") }),
      annotations: { readOnlyHint: true },
    },
    async (input) => {
      const model = mediaModelOf(input.model)
      if (!model) return refused(`Unknown model "${input.model}". Call list_models.`)
      if (!model.guide)
        return refused(`${model.name} has no guide. Its controls are in list_models.`)
      return { content: [{ type: "text", text: model.guide }] }
    }
  )

  for (const model of models) {
    const { guide } = model
    if (!guide) continue
    server.registerResource(
      `${model.id}-guide`,
      guideUri(model),
      { title: `${model.name} prompt guide`, mimeType: "text/markdown" },
      async (uri) => ({ contents: [{ uri: uri.href, mimeType: "text/markdown", text: guide }] })
    )
  }

  server.registerTool(
    "generate",
    {
      title: "Generate media",
      description: [
        `Generate images, video or audio: 1 to ${MAX_BATCH} tasks in one call, each with its own model,`,
        "prompt, params and references. Send tasks the user asked for together: a client that can ask",
        "its user is sent one confirmation with every task's quote, and if any task is invalid nothing",
        "is recorded. Each run is billed by the provider, so prefer runs=1 unless asked for variations.",
        "Images usually finish within the call; video returns tasks to collect with get_task.",
        "Pass a client_key per task to make a retry idempotent.",
        "Returns the tasks in order with their quotes and, once done, public output URLs.",
      ].join(" "),
      inputSchema: z.object({
        tasks: z
          .array(
            z.object({
              model: z.string().describe("A model id or name from list_models."),
              prompt: z
                .string()
                .default("")
                .describe(
                  "Required, except by a model whose mode runs without one (layer decomposition)."
                ),
              params: params.optional(),
              references: z.array(reference).max(50).optional(),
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
            `How long to wait for the results, at most ${MAX_WAIT_S}. Default ${MAX_WAIT_S} when every task is image or audio, 0 when any is video.`
          ),
      }),
    },
    async (input, ctx) => {
      const requests = input.tasks.map((task) => ({
        model: task.model,
        prompt: task.prompt,
        params: task.params as never,
        references: task.references,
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

      if (fresh.length && canConfirm(server.server.getClientCapabilities())) {
        const answer = inputResponse(ctx.mcpReq.inputResponses, "confirm")
        if (answer.kind !== "elicit")
          return inputRequired({
            inputRequests: {
              confirm: inputRequired.elicit({
                message: confirmation(checked as Checked[]),
                requestedSchema: { type: "object", properties: {} },
              }),
            },
          })
        if (answer.action === "decline")
          return refused("The user declined these generations. Do not retry them unless they ask.")
        if (answer.action !== "accept")
          return refused(
            `The confirmation was not answered (${answer.action}): the client closed it without showing a choice. Ask the user before retrying.`
          )
      }

      const submitted = await submitTasks(caller, requests, { off, existing })
      const accepted = submitted.flatMap((result) => ("ok" in result ? [result.ok] : []))
      await enqueueTasks(accepted)
      if (
        takesTasks() &&
        accepted.length === submitted.length &&
        accepted.some((task) => !FINAL.has(task.state))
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
    }
  )

  server.registerTool(
    "get_task",
    {
      title: "Get tasks",
      description:
        "State, outputs and cost of 1 to 6 generation tasks. Collect a whole batch in one call; wait_seconds blocks until all finish or the time passes.",
      inputSchema: z.object({
        task_ids: z.array(z.string()).min(1).max(MAX_BATCH),
        wait_seconds: z.number().min(0).default(0).describe(`At most ${MAX_WAIT_S}.`),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ task_ids, wait_seconds }, ctx) => {
      const batch = await batchOf(task_ids)
      if (!batch) return refused("No such task.")
      const report = reporterOf(ctx)
      const advanced = await Promise.all(
        batch.map((found) =>
          FINAL.has(found.state) ? Promise.resolve(found) : advanceTaskRow(found)
        )
      )
      const finalBatch =
        wait_seconds > 0 && advanced.some((task) => !FINAL.has(task.state))
          ? await waitForBatch(advanced, wait_seconds, ctx, report)
          : advanced
      return batchResult(finalBatch.map((task) => taskView(task)))
    }
  )

  server.registerTool(
    "view_output",
    {
      title: "View output",
      description: [
        "Look at a task's generated images, scaled to fit 1024px, to judge them before refining",
        "the prompt. index (1-based, as in the output names) picks one image; without it, all of",
        "them. Video and audio can't be viewed; open their URLs instead.",
      ].join(" "),
      inputSchema: z.object({
        task_id: z.string(),
        index: z.number().int().min(1).optional(),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ task_id, index }) => {
      const task = await taskOf(task_id)
      if (!task || task.userId !== caller.userId) return refused("No such task.")
      const files = storedOf(task.providerRef)
      const picked = files
        .map((file, i) => ({ ...file, n: i + 1, url: outputUrl(file) }))
        .filter((file) => index === undefined || file.n === index)
      if (picked.length === 0)
        return refused(
          files.length === 0
            ? `The task has no outputs yet (${task.state}).`
            : `The task has ${files.length} outputs; index ${index} is out of range.`
        )
      const images = picked.filter((file) => file.mime.startsWith("image/"))
      if (images.length === 0)
        return refused(`These outputs are ${picked[0]?.mime}, not images. Open their URLs instead.`)
      try {
        const previews = await Promise.all(images.map((file) => previewOf(file.id)))
        return {
          content: images.flatMap((file, i) => {
            const preview = previews[i]
            const label = `${task.modality}-${file.n}: ${file.url} (${file.width ?? "?"}x${file.height ?? "?"})`
            return preview
              ? [
                  { type: "text" as const, text: label },
                  { type: "image" as const, data: preview.data, mimeType: preview.mimeType },
                ]
              : [{ type: "text" as const, text: `${label} is missing from storage.` }]
          }),
        }
      } catch (error) {
        return refused(`Could not render a preview: ${(error as Error).message}`)
      }
    }
  )

  server.registerTool(
    "list_tasks",
    {
      title: "Search tasks",
      description:
        "Search the generation log, newest first. Each task has its state, output URLs, cost and the start of its prompt; detail adds the full prompt, params and references. A next_offset means there are more.",
      inputSchema: z.object({
        query: z.string().optional().describe("Words the prompt contains, or a task id."),
        model: z.string().optional().describe("A model id from list_models."),
        limit: z.number().int().min(1).max(50).default(10),
        offset: z.number().int().min(0).default(0),
        detail: z.boolean().default(false),
        state: z
          .enum(["queued", "running", "confirming", "succeeded", "partial", "failed"])
          .optional(),
        since: isoDate.optional(),
        until: isoDate.optional(),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ limit, offset, detail, ...filter }) => {
      const rows = await listTasks(caller.userId, { ...filter, offset, limit: limit + 1 })
      const page = {
        tasks: rows
          .slice(0, limit)
          .map((row) => (detail ? taskDetail : taskSummary)(taskView(row))),
        next_offset: rows.length > limit ? offset + limit : undefined,
      }
      return { content: [jsonText(page)] }
    }
  )

  server.registerTool(
    "cost_report",
    {
      title: "Cost report",
      description:
        "Cost audit in USD at list price over a date range: totals, per model and per day, with quoted vs delivered cost and runs the provider may have billed without delivering.",
      inputSchema: z.object({ since: isoDate.optional(), until: isoDate.optional() }),
      annotations: { readOnlyHint: true },
    },
    async (range) => ({
      content: [
        { type: "text", text: JSON.stringify(await costReport(caller.userId, range), rounded) },
      ],
    })
  )

  return server
}

type ToolInfo = { name: string; title: string; description: string }

let cachedTools: Promise<ToolInfo[]> | undefined

export function toolsOf(): Promise<ToolInfo[]> {
  cachedTools ??= (async () => {
    const response = await createMcpHandler(() => mcpServer({ userId: "", clientId: null })).fetch(
      new Request(`${env.BETTER_AUTH_URL}/mcp`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      })
    )
    const data = /^data: (\{.*)$/m.exec(await response.text())?.[1]
    return toolList.parse(JSON.parse(data ?? "null")).result.tools
  })().catch((error) => {
    cachedTools = undefined
    throw error
  })
  return cachedTools
}

const toolList = z.object({
  result: z.object({
    tools: z.array(z.object({ name: z.string(), title: z.string(), description: z.string() })),
  }),
})
