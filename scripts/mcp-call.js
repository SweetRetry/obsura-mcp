import { createHash, randomBytes } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { SkillsClient } from "@modelcontextprotocol/client/ext/skills"

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const CACHE = join(repositoryRoot, "node_modules/.cache/obsura-mcp-call.json")
const REDIRECT_URI = "http://127.0.0.1/mcp-call/callback"

const usage = `Usage: pnpm mcp:call <tool> [json arguments]
       pnpm mcp:call --tools
       pnpm mcp:call --skills

Calls a tool on the local Obsura (BETTER_AUTH_URL in apps/web/.env, or OBSURA_URL)
through the same OAuth flow an MCP client uses, signed in as the first ADMIN_EMAILS
address through /dev/sign-in. Start the app first with pnpm dev.
--skills lists the MCP skills and reads each one, checked against its published digest.
run bills the real provider.`

function localUrl() {
  if (process.env.OBSURA_URL) return process.env.OBSURA_URL.replace(/\/$/, "")
  const file = join(repositoryRoot, "apps/web/.env")
  const line = existsSync(file) && /^BETTER_AUTH_URL=(.+)$/m.exec(readFileSync(file, "utf8"))
  if (!line) throw new Error("Set BETTER_AUTH_URL in apps/web/.env or OBSURA_URL.")
  return line[1]
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\/$/, "")
}

const base64url = (bytes) => Buffer.from(bytes).toString("base64url")

async function redirectOf(response, base, step) {
  if (response.status >= 300 && response.status < 400)
    return new URL(response.headers.get("location"), base)
  return new URL((await (await expect(response, "ok", step)).json()).url, base)
}

async function expect(response, status, step) {
  if (status === "ok" ? response.ok : response.status === status) return response
  throw new Error(`${step} answered ${response.status}: ${(await response.text()).slice(0, 500)}`)
}

async function signIn(base) {
  const response = await fetch(`${base}/dev/sign-in`, { redirect: "manual" }).catch(() => {
    throw new Error(`Nothing answers at ${base}. Start the app with pnpm dev.`)
  })
  await expect(response, 302, "/dev/sign-in")
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ")
}

async function register(base) {
  const response = await fetch(`${base}/api/auth/oauth2/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_name: "mcp:call (local)",
      redirect_uris: [REDIRECT_URI],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code"],
      response_types: ["code"],
    }),
  })
  return (await (await expect(response, "ok", "Client registration")).json()).client_id
}

async function authorize(base, clientId) {
  const cookie = await signIn(base)
  const verifier = base64url(randomBytes(32))
  const query = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    scope: "openid",
    state: base64url(randomBytes(16)),
    code_challenge: base64url(createHash("sha256").update(verifier).digest()),
    code_challenge_method: "S256",
    resource: `${base}/mcp`,
  })
  const asked = await fetch(`${base}/api/auth/oauth2/authorize?${query}`, {
    headers: { cookie },
    redirect: "manual",
  })
  let next = await redirectOf(asked, base, "Authorization")
  if (next.pathname === "/consent") {
    const consent = await fetch(`${base}/api/auth/oauth2/consent`, {
      method: "POST",
      headers: { cookie, origin: base, "content-type": "application/json" },
      body: JSON.stringify({ accept: true, oauth_query: next.search.slice(1) }),
    })
    next = await redirectOf(consent, base, "Consent")
  }
  const code = next.searchParams.get("code")
  if (!code) throw new Error(`Authorization ended at ${next} without a code.`)
  const token = await fetch(`${base}/api/auth/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: REDIRECT_URI,
      client_id: clientId,
      code_verifier: verifier,
      resource: `${base}/mcp`,
    }),
  })
  return (await (await expect(token, "ok", "Token exchange")).json()).access_token
}

function readCache(base) {
  if (!existsSync(CACHE)) return {}
  const cached = JSON.parse(readFileSync(CACHE, "utf8"))
  return cached.base === base ? cached : {}
}

function writeCache(entry) {
  mkdirSync(dirname(CACHE), { recursive: true })
  writeFileSync(CACHE, JSON.stringify(entry), { mode: 0o600 })
}

async function connected(base, token) {
  const client = new Client({ name: "mcp:call", version: "1.0.0" })
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
        requestInit: { headers: { authorization: `Bearer ${token}` } },
      })
    )
    return client
  } catch (error) {
    if (error?.data?.status === 401) return null
    throw error
  }
}

async function session() {
  const base = localUrl()
  let { clientId, token } = readCache(base)
  const client = token && (await connected(base, token))
  if (client) return client
  if (!clientId) clientId = await register(base)
  token = await authorize(base, clientId).catch(async () => {
    clientId = await register(base)
    return authorize(base, clientId)
  })
  writeCache({ base, clientId, token })
  const fresh = await connected(base, token)
  if (!fresh) throw new Error("The local server refused a fresh token.")
  return fresh
}

const printed = (result) =>
  result?.content
    ?.map((part) => {
      if (part.type !== "text") return JSON.stringify(part)
      try {
        return JSON.stringify(JSON.parse(part.text), null, 2)
      } catch {
        return part.text
      }
    })
    .join("\n") ?? JSON.stringify(result, null, 2)

const [name, args] = process.argv.slice(2)
if (!name || name === "--help") {
  console.log(usage)
  process.exit(name ? 0 : 1)
}
try {
  const client = await session()
  if (name === "--tools") {
    const { tools } = await client.listTools()
    for (const tool of tools) console.log(`${tool.name}\t${tool.description?.split("\n")[0] ?? ""}`)
  } else if (name === "--skills") {
    const skillsClient = new SkillsClient(client)
    const { skills } = await skillsClient.list()
    for (const skill of skills) {
      const { body } = await skillsClient.read(skill)
      console.log(
        `${skill.frontmatter.name}\t${body.length} characters\t${skill.frontmatter.description}`
      )
    }
  } else {
    const result = await client.callTool({ name, arguments: args ? JSON.parse(args) : {} })
    console.log(printed(result))
    if (result.isError) process.exitCode = 1
  }
  await client.close()
} catch (error) {
  console.error(`✗ ${error.message}`)
  process.exitCode = 1
}
