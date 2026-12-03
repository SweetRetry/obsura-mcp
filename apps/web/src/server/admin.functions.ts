import {
  TASK_STATES,
  generationTask,
  oauthClient,
  oauthConsent,
  oauthRefreshToken,
} from "@db/schema"
import { models, type Price, providers } from "@workspace/model-providers"
import { createServerFn } from "@tanstack/react-start"
import { getRequest } from "@tanstack/react-start/server"
import env from "@env"
import { and, db, desc, eq, isNull, max, sql, sum } from "void/db"
import { z } from "zod"

import { getAuth } from "./auth/auth.server"
import { signedIn } from "./auth/session.functions"
import { toolsOf } from "./mcp.server"
import { outputIdOf } from "./generation/runs.server"
import { advanceTask, taskOf } from "./generation/tasks.server"
import { offOf, setSwitch } from "./generation/switches.server"
import {
  costReport,
  countTasks,
  hourlyCostReport,
  listTasks,
  taskView,
} from "./generation/views.server"

const OPEN = new Set(["queued", "running", "confirming"])
const days = z.number().int().min(1).max(366)
const DAY = 86_400_000
const view = (row: Parameters<typeof taskView>[0]) => taskView(row, env.BETTER_AUTH_URL)

async function refresh<T extends { id: string; state: string }>(rows: T[]) {
  const open = rows.filter((row) => OPEN.has(row.state))
  await Promise.allSettled(open.map((row) => advanceTask(row.id)))
  return open.length > 0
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
    let rows = await listTasks(context.user.id, filter)
    if (await refresh(rows)) rows = await listTasks(context.user.id, filter)
    const models = await db
      .selectDistinct({ model: generationTask.model })
      .from(generationTask)
      .where(eq(generationTask.userId, context.user.id))
    return {
      tasks: rows.map(view),
      total: await countTasks(context.user.id, filter),
      pageSize: PAGE,
      models: models.map((row) => row.model).sort(),
    }
  })

export const taskDetail = createServerFn()
  .middleware([signedIn])
  .validator(z.object({ id: z.string().max(64) }))
  .handler(async ({ context, data }) => {
    let task = await taskOf(data.id)
    if (!task || task.userId !== context.user.id) return null
    if (OPEN.has(task.state)) {
      await advanceTask(task.id)
      task = (await taskOf(task.id)) ?? task
    }
    const [client] = task.clientId
      ? await db
          .select({ name: oauthClient.name })
          .from(oauthClient)
          .where(eq(oauthClient.clientId, task.clientId))
      : []
    return {
      task: view(task),
      price: task.price as Price | null,
      clientName: client?.name ?? null,
      sources: await sourcesOf(context.user.id, task.references),
    }
  })

async function sourcesOf(userId: string, references: { url: string }[]) {
  const origin = new URL(env.BETTER_AUTH_URL).origin
  const sources: Record<string, string> = {}
  for (const { url } of references) {
    const parsed = URL.parse(url)
    if (parsed?.origin !== origin || !parsed.pathname.startsWith("/f/")) continue
    const id = outputIdOf(parsed.pathname.slice(3))
    if (!id) continue
    const [row] = await db
      .select({ id: generationTask.id })
      .from(generationTask)
      .where(
        and(eq(generationTask.userId, userId), sql`${generationTask.providerRef} like ${`%${id}%`}`)
      )
      .limit(1)
    if (row) sources[url] = row.id
  }
  return sources
}

const HOUR = 3_600_000

export const consolePage = createServerFn()
  .middleware([signedIn])
  .validator(z.object({ days }))
  .handler(async ({ context, data }) => {
    const now = Date.now()
    const hourly = data.days === 1
    const startHour = Math.floor(now / HOUR) * HOUR - 23 * HOUR
    const since = new Date(hourly ? startHour : (Math.floor(now / DAY) - data.days + 1) * DAY)

    const [{ basis, totals, byModel, byDay }, byHour, recentRows, off, clientRows] =
      await Promise.all([
        costReport(context.user.id, { since }),
        hourly ? hourlyCostReport(context.user.id, { since }) : Promise.resolve([]),
        listTasks(context.user.id, { limit: 5, offset: 0 }),
        offOf(),
        db
          .select({ disabled: oauthClient.disabled })
          .from(oauthConsent)
          .innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
          .where(eq(oauthConsent.userId, context.user.id)),
      ])

    const refreshed = (await refresh(recentRows))
      ? await listTasks(context.user.id, { limit: 5, offset: 0 })
      : recentRows

    const series = hourly
      ? (() => {
          const active = new Map(byHour.map((row) => [row.hour, row]))
          return Array.from({ length: 24 }, (_, index) => {
            const iso = new Date(startHour + index * HOUR).toISOString().slice(0, 13) + ":00:00Z"
            const row = active.get(iso)
            return {
              bucket: iso,
              costUsd: row?.costUsd ?? 0,
              tasks: row?.tasks ?? 0,
              failed: row?.failed ?? 0,
            }
          })
        })()
      : (() => {
          const active = new Map(byDay.map((row) => [row.day, row]))
          return Array.from({ length: data.days }, (_, index) => {
            const bucket = new Date(since.getTime() + index * DAY).toISOString().slice(0, 10)
            const row = active.get(bucket)
            return {
              bucket,
              costUsd: row?.costUsd ?? 0,
              tasks: row?.tasks ?? 0,
              failed: row?.failed ?? 0,
            }
          })
        })()

    const keys = env as unknown as Record<string, string | undefined>
    const keylessProviders = providers.filter(
      (provider) => !off.providers.has(provider.id) && !keys[provider.keyEnv]
    ).length
    const activeModels = models.filter(
      (model) => !off.models.has(model.id) && !off.providers.has(model.provider)
    ).length
    const activeClients = clientRows.filter((client) => !client.disabled).length

    return {
      basis,
      hourly,
      totals,
      byModel,
      series,
      recent: refreshed.map(view),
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
    const clients = await db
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
      .orderBy(desc(oauthConsent.createdAt))
    const usage = await db
      .select({
        clientId: generationTask.clientId,
        lastUsed: max(generationTask.createdAt),
        tasks: sql<number>`count(*)`,
        costUsd: sum(generationTask.costUsd).mapWith(Number),
      })
      .from(generationTask)
      .where(eq(generationTask.userId, context.user.id))
      .groupBy(generationTask.clientId)
    const byClient = new Map(usage.map((row) => [row.clientId, row]))
    return {
      mcpUrl: `${env.BETTER_AUTH_URL}/mcp`,
      tools: await toolsOf({ userId: context.user.id, clientId: null }),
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
