import type { Layer, Output, Usage } from "@workspace/model-providers"
import env from "@env"
import { storage } from "void/storage"

import { factsOf, mimeOf } from "./facts"
import type { Sent } from "./provider.server"

type Stored = {
  id: string
  mime: string
  bytes: number
  width?: number
  height?: number
  durationMs?: number
  layer?: Layer
}

export type Run =
  | { pending: string; undelivered?: string }
  | ({ stored: Stored[] } & Usage)
  | { failed: string; billable?: true }
  | { lost: string }

export const filesOf = (runs: Run[]) => runs.flatMap((run) => ("stored" in run ? run.stored : []))

export async function producerOf(url: string): Promise<string | null> {
  const id = outputIdOfUrl(url)
  const object = id && (await storage.head(outputKey(id)))
  return object ? (object.customMetadata?.task ?? null) : null
}

export const outputKey = (id: string) => `o/${id}`

export function outputIdOf(fileName: string) {
  const id = fileName.split(".")[0] ?? ""
  return /^[0-9a-f]{32}$/.test(id) ? id : null
}

const EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "audio/mpeg": "mp3",
}

const workerHome = () => `${env.BETTER_AUTH_URL}/f`
const publicHome = () => env.OUTPUTS_URL?.replace(/\/$/, "") ?? workerHome()

export const outputUrl = (file: { id: string; mime: string }) =>
  `${publicHome()}/${file.id}.${EXT[file.mime] ?? "bin"}`

export function outputIdOfUrl(url: string) {
  const home = [publicHome(), workerHome()].find((prefix) => url.startsWith(`${prefix}/`))
  return home ? outputIdOf(url.slice(home.length + 1).split(/[?#]/)[0] ?? "") : null
}

const FETCH_TRIES = 3
const FETCH_MS = 30_000
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function download(url: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_MS) }).catch(
      (error: unknown) => {
        if (attempt === FETCH_TRIES) throw error
        return null
      }
    )
    if (response && (response.ok || (response.status < 500 && response.status !== 429)))
      return response
    if (attempt === FETCH_TRIES) return response!
    await sleep(1000 * attempt)
  }
}

const randomId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("")

function bytesOfBase64(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
  return bytes
}

async function store(taskId: string, output: Output): Promise<Stored> {
  let bytes: Uint8Array
  let mime: string
  if (output.asset.kind === "inline") {
    bytes = bytesOfBase64(output.asset.base64)
    mime = output.asset.mime
  } else {
    const response = await download(output.asset.url)
    if (!response.ok) throw new Error(`Fetching an output answered ${response.status}`)
    bytes = new Uint8Array(await response.arrayBuffer())
    mime = response.headers.get("content-type")?.split(";")[0] ?? "application/octet-stream"
  }
  mime = mimeOf(bytes, mime)
  const id = randomId()
  await storage.put(outputKey(id), bytes, {
    httpMetadata: { contentType: mime },
    customMetadata: { task: taskId },
  })
  const facts = factsOf(bytes)
  return {
    id,
    mime,
    bytes: bytes.length,
    width: facts.width ?? output.width,
    height: facts.height ?? output.height,
    durationMs: facts.durationMs ?? output.durationMs,
    ...(output.layer && { layer: output.layer }),
  }
}

export async function runOf(taskId: string, sent: Sent, providerTask?: string): Promise<Run> {
  if (sent.state === "pending") return { pending: sent.taskId }
  if (sent.state === "failed") return { failed: sent.reason }
  if (sent.state === "unknown") return { lost: sent.reason }
  if (!sent.result.results.length) return { failed: "The provider delivered no file." }
  try {
    const stored = await Promise.all(sent.result.results.map((output) => store(taskId, output)))
    return { stored, ...sent.result.usage }
  } catch (error) {
    return providerTask
      ? { pending: providerTask, undelivered: String(error) }
      : { failed: String(error), billable: true }
  }
}
