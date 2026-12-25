import { oauthClient, oauthConsent, oauthRefreshToken, spendGrant } from "@db/schema"
import { createServerFn } from "@tanstack/react-start"
import env from "@env"
import { and, db, eq, isNull } from "void/db"
import { z } from "zod"

import { signedIn } from "./auth/session.functions"
import { AUTO_APPROVE_CHOICES } from "./generation/approval"
import { connectedClientsOf } from "./connect.server"
import { endGrant, setAutoApprove } from "./generation/approval.server"
import { toolsOf } from "./mcp.server"
import { skillIndex } from "./skills.server"

export const connection = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => ({
    mcpUrl: `${env.BETTER_AUTH_URL}/mcp`,
    tools: toolsOf(),
    skills: await skillIndex(),
    ...(await connectedClientsOf(context.user.id)),
  }))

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
