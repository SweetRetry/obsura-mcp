import { oauthClient, oauthConsent } from "@db/schema"
import { models, providers } from "@workspace/model-providers"
import { createServerFn } from "@tanstack/react-start"
import env from "@env"
import { and, count, db, eq, isNull, or } from "void/db"
import { z } from "zod"

import { signedIn } from "./auth/session.functions"
import { configured } from "./generation/provider.server"
import { isOn, switchedOffQuery, toOff } from "./generation/switches.server"
import { advance } from "./generation/tasks.server"
import {
  type Bucket,
  COST_BASIS,
  costByModelQuery,
  listTasks,
  seriesQuery,
  summarizeCostRows,
  taskView,
} from "./generation/views.server"

const HOUR = 3_600_000
const DAY = 86_400_000
const RECENT_BUDGET_MS = 2_500

const BUCKETS: Record<Bucket, { ms: number; keyOf: (iso: string) => string }> = {
  hour: { ms: HOUR, keyOf: (iso) => `${iso.slice(0, 13)}:00:00Z` },
  day: { ms: DAY, keyOf: (iso) => iso.slice(0, 10) },
}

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
  .validator(z.object({ days: z.number().int().min(1).max(366) }))
  .handler(async ({ context, data }) => {
    const unit: Bucket = data.days === 1 ? "hour" : "day"
    const { ms, keyOf } = BUCKETS[unit]
    const slots = unit === "hour" ? 24 : data.days
    const start = Math.floor(Date.now() / ms) * ms - (slots - 1) * ms
    const since = new Date(start)

    const [byModel, rows, recent, offRows, [clients]] = await db.batch([
      costByModelQuery(context.user.id, { since }),
      seriesQuery(context.user.id, { since }, unit),
      listTasks(context.user.id, { limit: 5, offset: 0 }),
      switchedOffQuery(),
      activeClientsQuery(context.user.id),
    ])
    const byBucket = new Map(rows.map((row) => [row.bucket, row]))
    const series = Array.from({ length: slots }, (_, index) => {
      const bucket = keyOf(new Date(start + index * ms).toISOString())
      const row = byBucket.get(bucket)
      return {
        bucket,
        costUsd: row?.costUsd ?? 0,
        tasks: row?.tasks ?? 0,
        failed: row?.failed ?? 0,
      }
    })
    const off = toOff(offRows)

    return {
      basis: COST_BASIS,
      hourly: unit === "hour",
      totals: summarizeCostRows(byModel),
      byModel,
      series,
      recent: (await advance(recent, { within: RECENT_BUDGET_MS })).map(taskView),
      platform: {
        activeModels: models.filter((model) => isOn(off, model)).length,
        totalModels: models.length,
        keylessProviders: providers.filter(
          (provider) => !off.providers.has(provider.id) && !configured(provider)
        ).length,
        activeClients: clients?.n ?? 0,
        mcpUrl: `${env.BETTER_AUTH_URL}/mcp`,
      },
    }
  })
