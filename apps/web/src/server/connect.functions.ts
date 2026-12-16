import {
  generationTask,
  oauthClient,
  oauthConsent,
  oauthRefreshToken,
  spendGrant,
} from "@db/schema"
import { createServerFn } from "@tanstack/react-start"
import env from "@env"
import { and, db, desc, eq, isNull, max, sql, sum } from "void/db"
import { z } from "zod"

import { signedIn } from "./auth/session.functions"
import { AUTO_APPROVE_CHOICES } from "./generation/approval"
import { endGrant, setAutoApprove, spendingOf } from "./generation/approval.server"
import { toolsOf } from "./mcp.server"

const grantView = (grant: { limitUsd: number; spentUsd: number; expiresAt: Date } | undefined) =>
  grant
    ? {
        leftUsd: Math.max(grant.limitUsd - grant.spentUsd, 0),
        expiresAt: grant.expiresAt.toISOString(),
      }
    : null

export const connection = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => {
    const spending = spendingOf(context.user.id)
    const [clients, usage] = await db.batch([
      db
        .select({
          clientId: oauthClient.clientId,
          name: oauthClient.name,
          disabled: oauthClient.disabled,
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
    const { autoApproveUsd, grants } = await spending
    const grantOf = new Map(grants.map((grant) => [grant.clientId, grant]))
    return {
      mcpUrl: `${env.BETTER_AUTH_URL}/mcp`,
      tools: toolsOf(),
      autoApproveUsd,
      clients: clients.map((client) => ({
        ...client,
        consentedAt: client.consentedAt?.toISOString() ?? null,
        lastUsed: byClient.get(client.clientId)?.lastUsed?.toISOString() ?? null,
        tasks: byClient.get(client.clientId)?.tasks ?? 0,
        costUsd: byClient.get(client.clientId)?.costUsd ?? 0,
        grant: grantView(grantOf.get(client.clientId)),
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
      db
        .delete(spendGrant)
        .where(and(eq(spendGrant.clientId, data.clientId), eq(spendGrant.userId, context.user.id))),
    ])
    return { ok: true }
  })

export const setAutoApproveLimit = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ usd: z.literal(AUTO_APPROVE_CHOICES) }))
  .handler(async ({ context, data }) => {
    await setAutoApprove(context.user.id, data.usd)
    return { ok: true }
  })

export const endClientGrant = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ clientId: z.string().max(200) }))
  .handler(async ({ context, data }) => {
    await endGrant(context.user.id, data.clientId)
    return { ok: true }
  })
