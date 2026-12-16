import { autoApproveLimit, generationTask, spendGrant } from "@db/schema"
import { and, db, eq, gt, gte, sql, sum } from "void/db"

import { AUTO_APPROVE_USD, GRANT_MS, GRANT_USD, type Grant } from "./approval"

const autoApproveQuery = (userId: string) =>
  db.select().from(autoApproveLimit).where(eq(autoApproveLimit.userId, userId))

const grantsQuery = (userId: string, now: Date) =>
  db
    .select({
      clientId: spendGrant.clientId,
      limitUsd: spendGrant.limitUsd,
      expiresAt: spendGrant.expiresAt,
      spentUsd: sum(
        sql<number>`coalesce(${generationTask.costUsd}, ${generationTask.quoteUsd})`
      ).mapWith(Number),
    })
    .from(spendGrant)
    .leftJoin(
      generationTask,
      and(
        eq(generationTask.userId, spendGrant.userId),
        eq(generationTask.clientId, spendGrant.clientId),
        gte(generationTask.createdAt, spendGrant.createdAt)
      )
    )
    .where(and(eq(spendGrant.userId, userId), gt(spendGrant.expiresAt, now)))
    .groupBy(spendGrant.userId, spendGrant.clientId)

type ClientGrant = Grant & { clientId: string }

export async function spendingOf(userId: string, now = new Date()) {
  const [limits, grants] = await db.batch([autoApproveQuery(userId), grantsQuery(userId, now)])
  return {
    autoApproveUsd: limits[0]?.usd ?? AUTO_APPROVE_USD,
    grants: grants.map((grant): ClientGrant => ({ ...grant, spentUsd: grant.spentUsd ?? 0 })),
  }
}

export async function setAutoApprove(userId: string, usd: number) {
  await db
    .insert(autoApproveLimit)
    .values({ userId, usd })
    .onConflictDoUpdate({ target: autoApproveLimit.userId, set: { usd } })
}

export async function grantSpend(userId: string, clientId: string, now = new Date()) {
  const grant = { limitUsd: GRANT_USD, expiresAt: new Date(now.getTime() + GRANT_MS) }
  await db
    .insert(spendGrant)
    .values({ userId, clientId, ...grant })
    .onConflictDoUpdate({
      target: [spendGrant.userId, spendGrant.clientId],
      set: { ...grant, createdAt: sql`excluded.created_at` },
    })
}

export async function endGrant(userId: string, clientId: string) {
  await db
    .delete(spendGrant)
    .where(and(eq(spendGrant.userId, userId), eq(spendGrant.clientId, clientId)))
}
