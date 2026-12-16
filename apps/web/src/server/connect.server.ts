import { generationTask, oauthClient, oauthConsent } from "@db/schema"
import { db, desc, eq, max, sql, sum } from "void/db"

import { spendingOf } from "./generation/approval.server"

const grantView = (grant: { limitUsd: number; spentUsd: number; expiresAt: Date } | undefined) =>
  grant
    ? {
        leftUsd: Math.max(grant.limitUsd - grant.spentUsd, 0),
        expiresAt: grant.expiresAt.toISOString(),
      }
    : null

export async function connectedClientsOf(userId: string) {
  const [[clients, usage], { autoApproveUsd, grants }] = await Promise.all([
    db.batch([
      db
        .select({
          clientId: oauthClient.clientId,
          name: oauthClient.name,
          disabled: oauthClient.disabled,
          consentedAt: oauthConsent.createdAt,
        })
        .from(oauthConsent)
        .innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
        .where(eq(oauthConsent.userId, userId))
        .orderBy(desc(oauthConsent.createdAt)),
      db
        .select({
          clientId: generationTask.clientId,
          lastUsed: max(generationTask.createdAt),
          tasks: sql<number>`count(*)`,
          costUsd: sum(generationTask.costUsd).mapWith(Number),
        })
        .from(generationTask)
        .where(eq(generationTask.userId, userId))
        .groupBy(generationTask.clientId),
    ]),
    spendingOf(userId),
  ])
  const byClient = new Map(usage.map((row) => [row.clientId, row]))
  const grantOf = new Map(grants.map((grant) => [grant.clientId, grant]))
  return {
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
}
