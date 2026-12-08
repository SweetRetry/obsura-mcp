import {
  TASK_STATES,
  generationOutput,
  generationTask,
  oauthClient,
  oauthConsent,
  oauthRefreshToken,
} from "@db/schema"
import { models, type Price, providers } from "@workspace/model-providers"
import { createServerFn } from "@tanstack/react-start"
import { getRequest } from "@tanstack/react-start/server"
import env from "@env"
import { and, count, db, desc, eq, inArray, isNull, max, or, sql, sum } from "void/db"
import { z } from "zod"

import { getAuth } from "./auth/auth.server"
import { signedIn } from "./auth/session.functions"
import { toolsOf } from "./mcp.server"
import { outputIdOfUrl } from "./generation/runs.server"
import { advanceTaskRow, taskOf, type TaskRow } from "./generation/tasks.server"
import { offOf, setSwitch, switchedOffQuery, toOff } from "./generation/switches.server"
import {
  COST_BASIS,
  costByDayQuery,
  costByModelQuery,
  countTasks,
  hourlyCostQuery,
  listTasks,
  summarizeCostRows,
  taskView,
} from "./generation/views.server"

const OPEN = new Set(["queued", "running", "confirming"])
const days = z.number().int().min(1).max(366)
const DAY = 86_400_000

async function refresh(rows: TaskRow[]): Promise<TaskRow[]> {
  const openIndices: number[] = []
  for (let i = 0; i < rows.length; i++) {
    if (OPEN.has(rows[i]!.state)) openIndices.push(i)
  }
  if (!openIndices.length) return rows
  const settled = await Promise.allSettled(openIndices.map((i) => advanceTaskRow(rows[i]!)))
  const next = [...rows]
  for (let j = 0; j < openIndices.length; j++) {
    const result = settled[j]!
    if (result.status === "fulfilled") next[openIndices[j]!] = result.value
  }
  return next
}

export const currentUser = createServerFn().handler(async () => {
  const session = await getAuth().api.getSession({ headers: getRequest().headers })
  return session ? { id: session.user.id, email: session.user.email } : null
})

const PAGE = 25

export const tasksPage = createServerFn()
  .middleware([signedIn])
  .validator(
    z.object({
      q: z.string().max(200).optional(),
      model: z.string().max(100).optional(),
      state: z.enum(TASK_STATES).optional(),
      page: z.number().int().min(1).max(10_000),
    })
  )
  .handler(async ({ context, data }) => {
    const filter = {
      query: data.q,
      model: data.model,
      state: data.state,
      limit: PAGE,
      offset: (data.page - 1) * PAGE,
    }
    const [rows, distinctModels, [counted]] = await db.batch([
      listTasks(context.user.id, filter),
      db
        .selectDistinct({ model: generationTask.model })
        .from(generationTask)
        .where(eq(generationTask.userId, context.user.id)),
      countTasks(context.user.id, filter),
    ])
    const tasks = await refresh(rows)
    return {
      tasks: tasks.map((task) => taskView(task)),
      total: counted?.n ?? 0,
      pageSize: PAGE,
      models: distinctModels.map((row) => row.model).sort(),
    }
  })

export const taskDetail = createServerFn()
  .middleware([signedIn])
  .validator(z.object({ id: z.string().max(64) }))
  .handler(async ({ context, data }) => {
    let task = await taskOf(data.id)
    if (!task || task.userId !== context.user.id) return null
    if (OPEN.has(task.state)) task = await advanceTaskRow(task)

    const urlsById = new Map<string, string[]>()
    for (const { url } of task.references) {
      const id = outputIdOfUrl(url)
      if (!id) continue
      const list = urlsById.get(id)
      if (list) list.push(url)
      else urlsById.set(id, [url])
    }
    const outputIds = [...urlsById.keys()]

    const clientQuery = task.clientId
      ? db
          .select({ name: oauthClient.name })
          .from(oauthClient)
          .where(eq(oauthClient.clientId, task.clientId))
      : null
    const outputsQuery = outputIds.length
      ? db
          .select({ id: generationOutput.id, taskId: generationOutput.taskId })
          .from(generationOutput)
          .where(
            and(
              eq(generationOutput.userId, context.user.id),
              inArray(generationOutput.id, outputIds)
            )
          )
      : null

    let clientName: string | null = null
    let matchedOutputs: { id: string; taskId: string }[] = []

    if (clientQuery && outputsQuery) {
      const [[client], rows] = await db.batch([clientQuery, outputsQuery])
      clientName = client?.name ?? null
      matchedOutputs = rows
    } else if (clientQuery) {
      const [client] = await clientQuery
      clientName = client?.name ?? null
    } else if (outputsQuery) {
      matchedOutputs = await outputsQuery
    }

    const sources: Record<string, string> = {}
    for (const row of matchedOutputs) {
      for (const url of urlsById.get(row.id) ?? []) sources[url] = row.taskId
    }

    return {
      task: taskView(task),
      price: task.price as Price | null,
      clientName,
      sources,
    }
  })

const HOUR = 3_600_000

const activeClientsQuery = (userId: string) =>
  db
    .select({ n: count() })
    .from(oauthConsent)
    .innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
    .where(
      and(
        eq(oauthConsent.userId, userId),
        or(isNull(oauthClient.disabled), eq(oauthClient.disabled, false))
      )
    )

export const consolePage = createServerFn()
  .middleware([signedIn])
  .validator(z.object({ days }))
  .handler(async ({ context, data }) => {
    const now = Date.now()
    const hourly = data.days === 1
    const startHour = Math.floor(now / HOUR) * HOUR - 23 * HOUR
    const since = new Date(hourly ? startHour : (Math.floor(now / DAY) - data.days + 1) * DAY)

    let byModel: Awaited<ReturnType<typeof costByModelQuery>>
    let series: { bucket: string; costUsd: number; tasks: number; failed: number }[]
    let recentRows: TaskRow[]
    let offRows: Awaited<ReturnType<typeof switchedOffQuery>>
    let activeClients: number

    if (hourly) {
      const [modelRows, byHour, recent, switched, [clients]] = await db.batch([
        costByModelQuery(context.user.id, { since }),
        hourlyCostQuery(context.user.id, { since }),
        listTasks(context.user.id, { limit: 5, offset: 0 }),
        switchedOffQuery(),
        activeClientsQuery(context.user.id),
      ])
      byModel = modelRows
      recentRows = recent
      offRows = switched
      activeClients = clients?.n ?? 0
      const active = new Map(byHour.map((row) => [row.hour, row]))
      series = Array.from({ length: 24 }, (_, index) => {
        const iso = new Date(startHour + index * HOUR).toISOString().slice(0, 13) + ":00:00Z"
        const row = active.get(iso)
        return {
          bucket: iso,
          costUsd: row?.costUsd ?? 0,
          tasks: row?.tasks ?? 0,
          failed: row?.failed ?? 0,
        }
      })
    } else {
      const [modelRows, byDay, recent, switched, [clients]] = await db.batch([
        costByModelQuery(context.user.id, { since }),
        costByDayQuery(context.user.id, { since }),
        listTasks(context.user.id, { limit: 5, offset: 0 }),
        switchedOffQuery(),
        activeClientsQuery(context.user.id),
      ])
      byModel = modelRows
      recentRows = recent
      offRows = switched
      activeClients = clients?.n ?? 0
      const active = new Map(byDay.map((row) => [row.day, row]))
      series = Array.from({ length: data.days }, (_, index) => {
        const bucket = new Date(since.getTime() + index * DAY).toISOString().slice(0, 10)
        const row = active.get(bucket)
        return {
          bucket,
          costUsd: row?.costUsd ?? 0,
          tasks: row?.tasks ?? 0,
          failed: row?.failed ?? 0,
        }
      })
    }

    const refreshed = await refresh(recentRows)
    const off = toOff(offRows)
    const totals = summarizeCostRows(byModel)

    const keys = env as unknown as Record<string, string | undefined>
    const keylessProviders = providers.filter(
      (provider) => !off.providers.has(provider.id) && !keys[provider.keyEnv]
    ).length
    const activeModels = models.filter(
      (model) => !off.models.has(model.id) && !off.providers.has(model.provider)
    ).length

    return {
      basis: COST_BASIS,
      hourly,
      totals,
      byModel,
      series,
      recent: refreshed.map((task) => taskView(task)),
      platform: {
        activeModels,
        totalModels: models.length,
        keylessProviders,
        activeClients,
        mcpUrl: `${env.BETTER_AUTH_URL}/mcp`,
      },
    }
  })

export const modelsPage = createServerFn()
  .middleware([signedIn])
  .handler(async () => {
    const off = await offOf()
    const keys = env as unknown as Record<string, string | undefined>
    return {
      offModels: [...off.models],
      offProviders: [...off.providers],
      keyless: providers
        .filter((provider) => !keys[provider.keyEnv])
        .map((provider) => provider.id),
    }
  })

export const switchEntry = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(
    z.object({ kind: z.enum(["model", "provider"]), id: z.string().max(100), on: z.boolean() })
  )
  .handler(async ({ data }) => {
    await setSwitch(data.kind, data.id, data.on)
    return { ok: true }
  })

export const connection = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => {
    const [[clients, usage], tools] = await Promise.all([
      db.batch([
        db
          .select({
            clientId: oauthClient.clientId,
            name: oauthClient.name,
            disabled: oauthClient.disabled,
            registeredAt: oauthClient.createdAt,
            consentedAt: oauthConsent.createdAt,
          })
          .from(oauthConsent)
          .innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
          .where(eq(oauthConsent.userId, context.user.id))
          .orderBy(desc(oauthConsent.createdAt)),
        db
          .select({
            clientId: generationTask.clientId,
            lastUsed: max(generationTask.createdAt),
            tasks: sql<number>`count(*)`,
            costUsd: sum(generationTask.costUsd).mapWith(Number),
          })
          .from(generationTask)
          .where(eq(generationTask.userId, context.user.id))
          .groupBy(generationTask.clientId),
      ]),
      toolsOf(),
    ])
    const byClient = new Map(usage.map((row) => [row.clientId, row]))
    return {
      mcpUrl: `${env.BETTER_AUTH_URL}/mcp`,
      tools,
      clients: clients.map((client) => ({
        ...client,
        registeredAt: client.registeredAt?.toISOString() ?? null,
        consentedAt: client.consentedAt?.toISOString() ?? null,
        lastUsed: byClient.get(client.clientId)?.lastUsed?.toISOString() ?? null,
        tasks: byClient.get(client.clientId)?.tasks ?? 0,
        costUsd: byClient.get(client.clientId)?.costUsd ?? 0,
      })),
    }
  })

export const revokeClient = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ clientId: z.string().max(200) }))
  .handler(async ({ context, data }) => {
    const now = new Date()
    await db.batch([
      db.update(oauthClient).set({ disabled: true }).where(eq(oauthClient.clientId, data.clientId)),
      db
        .update(oauthRefreshToken)
        .set({ revoked: now })
        .where(
          and(
            eq(oauthRefreshToken.clientId, data.clientId),
            eq(oauthRefreshToken.userId, context.user.id),
            isNull(oauthRefreshToken.revoked)
          )
        ),
      db
        .delete(oauthConsent)
        .where(
          and(eq(oauthConsent.clientId, data.clientId), eq(oauthConsent.userId, context.user.id))
        ),
    ])
    return { ok: true }
  })
