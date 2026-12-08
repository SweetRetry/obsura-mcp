import { generationTask, oauthClient, oauthConsent, oauthRefreshToken } from "@db/schema"
import { createServerFn } from "@tanstack/react-start"
import env from "@env"
import { and, db, desc, eq, isNull, max, sql, sum } from "void/db"
import { z } from "zod"

import { signedIn } from "./auth/session.functions"
import { toolsOf } from "./mcp.server"

export const connection = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => {
    const [clients, usage] = await db.batch([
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
    ])
    const byClient = new Map(usage.map((row) => [row.clientId, row]))
    return {
      mcpUrl: `${env.BETTER_AUTH_URL}/mcp`,
      tools: toolsOf(),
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
