import { oauthClient } from "@db/schema"
import env from "@env"
import { createLocalJWKSet, type JSONWebKeySet, type JWTPayload, jwtVerify } from "jose"
import { db, eq } from "void/db"

import { getAuth, mcpResource } from "./auth.server"

const metadataUrl = () => `${env.BETTER_AUTH_URL}/.well-known/oauth-protected-resource/mcp`
const JWKS_TTL_MS = 5 * 60_000

type CachedJwks = {
  keySet: ReturnType<typeof createLocalJWKSet>
  expiresAt: number
}

let cachedJwks: CachedJwks | undefined
let pendingJwks: Promise<ReturnType<typeof createLocalJWKSet>> | undefined

async function jwksOf(forceRefresh = false) {
  const now = Date.now()
  if (!forceRefresh && cachedJwks && cachedJwks.expiresAt > now) {
    return { keySet: cachedJwks.keySet, fromCache: true }
  }
  if (forceRefresh) cachedJwks = undefined
  pendingJwks ??= getAuth()
    .api.getJwks()
    .then((jwks) => {
      const keySet = createLocalJWKSet(jwks as JSONWebKeySet)
      cachedJwks = { keySet, expiresAt: Date.now() + JWKS_TTL_MS }
      return keySet
    })
    .finally(() => {
      pendingJwks = undefined
    })
  return { keySet: await pendingJwks, fromCache: false }
}

async function verifyAccessToken(token: string): Promise<JWTPayload> {
  const options = {
    issuer: `${env.BETTER_AUTH_URL}/api/auth`,
    audience: mcpResource(),
    typ: "at+jwt",
    requiredClaims: ["sub", "azp"],
  }
  const { keySet, fromCache } = await jwksOf()
  try {
    return (await jwtVerify(token, keySet, options)).payload
  } catch (error) {
    if (!fromCache) throw error
    const fresh = await jwksOf(true)
    return (await jwtVerify(token, fresh.keySet, options)).payload
  }
}

function unauthorized(error?: string) {
  const params = [`resource_metadata="${metadataUrl()}"`]
  if (error) params.unshift(`error="invalid_token"`, `error_description="${error}"`)
  return Response.json(
    { jsonrpc: "2.0", error: { code: -32000, message: error ?? "Unauthorized" }, id: null },
    { status: 401, headers: { "www-authenticate": `Bearer ${params.join(", ")}` } }
  )
}

export async function withMcpAuth(
  request: Request,
  handler: (claims: JWTPayload) => Promise<Response>
): Promise<Response> {
  const header = request.headers.get("authorization") ?? ""
  const token = /^Bearer (.+)$/i.exec(header)?.[1]
  if (!token) return unauthorized()
  let claims: JWTPayload
  try {
    claims = await verifyAccessToken(token)
  } catch (error) {
    return unauthorized(
      error instanceof Error ? error.message.replaceAll('"', "'") : "invalid token"
    )
  }
  const [client] = await db
    .select({ disabled: oauthClient.disabled })
    .from(oauthClient)
    .where(eq(oauthClient.clientId, String(claims.azp)))
  if (!client || client.disabled) return unauthorized("client revoked")
  return handler(claims)
}
