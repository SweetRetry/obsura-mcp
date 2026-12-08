import { generationTask, oauthClient } from "@db/schema"
import type { Price } from "@workspace/model-providers"
import { createServerFn } from "@tanstack/react-start"
import { and, db, eq, inArray } from "void/db"
import { z } from "zod"

import { TASK_STATES } from "@/lib/task-states"

import { signedIn } from "./auth/session.functions"
import { producerOf } from "./generation/runs.server"
import { advance, taskOf } from "./generation/tasks.server"
import { countTasks, listTasks, modelsUsedQuery, taskView } from "./generation/views.server"

const PAGE = 25
const PAGE_BUDGET_MS = 2_500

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
    const [rows, used, [counted]] = await db.batch([
      listTasks(context.user.id, filter),
      modelsUsedQuery(context.user.id),
      countTasks(context.user.id, filter),
    ])
    const tasks = await advance(rows, { within: PAGE_BUDGET_MS })
    return {
      tasks: tasks.map(taskView),
      total: counted?.n ?? 0,
      pageSize: PAGE,
      models: used.map((row) => row.model).sort(),
    }
  })

export const taskDetail = createServerFn()
  .middleware([signedIn])
  .validator(z.object({ id: z.string().max(64) }))
  .handler(async ({ context, data }) => {
    const found = await taskOf(data.id)
    if (!found || found.userId !== context.user.id) return null
    const urls = [...new Set(found.references.map((reference) => reference.url))]
    const [[task], producers] = await Promise.all([
      advance([found], { within: PAGE_BUDGET_MS }),
      Promise.all(urls.map(producerOf)),
    ])
    const producerIds = [...new Set(producers.filter((id) => id !== null))]
    const [clients, owned] = await db.batch([
      db
        .select({ name: oauthClient.name })
        .from(oauthClient)
        .where(eq(oauthClient.clientId, found.clientId ?? "")),
      db
        .select({ id: generationTask.id })
        .from(generationTask)
        .where(
          and(eq(generationTask.userId, context.user.id), inArray(generationTask.id, producerIds))
        ),
    ])
    const mine = new Set(owned.map((row) => row.id))
    const sources = Object.fromEntries(
      urls.flatMap((url, i) => {
        const producer = producers[i]
        return producer && mine.has(producer) ? [[url, producer]] : []
      })
    )
    return {
      task: taskView(task!),
      price: found.price as Price | null,
      clientName: clients[0]?.name ?? null,
      sources: sources as Record<string, string>,
    }
  })
