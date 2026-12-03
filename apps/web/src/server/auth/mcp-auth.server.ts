import { oauthClient } from "@db/schema"
import env from "@env"
import { createLocalJWKSet, type JSONWebKeySet, type JWTPayload, jwtVerify } from "jose"
import { db, eq } from "void/db"

import { getAuth, mcpResource } from "./auth.server"

const metadataUrl = () => `${env.BETTER_AUTH_URL}/.well-known/oauth-protected-resource/mcp`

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
    const jwks = (await getAuth().api.getJwks()) as JSONWebKeySet
    ;({ payload: claims } = await jwtVerify(token, createLocalJWKSet(jwks), {
      issuer: `${env.BETTER_AUTH_URL}/api/auth`,
      audience: mcpResource(),
      typ: "at+jwt",
      requiredClaims: ["sub", "azp"],
    }))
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
