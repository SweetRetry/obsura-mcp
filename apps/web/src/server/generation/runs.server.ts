import type { Layer, Output, Usage } from "@workspace/model-providers"
import env from "@env"
import { storage } from "void/storage"

import { type Facts, factsOf, mimeOf } from "./facts"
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
  "image/svg+xml": "svg",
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
const FETCH_MS = 120_000
const HEAD_BYTES = 64 * 1024
const TAIL_BYTES = 512 * 1024
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function download(url: string, headers?: HeadersInit): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(FETCH_MS) }).catch(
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

function okBody(response: Response): ReadableStream<Uint8Array> {
  if (!response.ok || !response.body)
    throw new Error(`Fetching an output answered ${response.status}`)
  return response.body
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

function joined(parts: Uint8Array[]): Uint8Array {
  const bytes = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of parts) {
    bytes.set(part, at)
    at += part.length
  }
  return bytes
}

async function headOf(url: string): Promise<Uint8Array> {
  const reader = okBody(await download(url, { range: `bytes=0-${HEAD_BYTES - 1}` })).getReader()
  const parts: Uint8Array[] = []
  let length = 0
  while (length < HEAD_BYTES) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    length += value.length
  }
  await reader.cancel()
  return joined(parts)
}

type Saved = { mime: string; bytes: number; facts: Facts }

async function putBytes(key: string, taskId: string, bytes: Uint8Array, fallback: string) {
  const mime = mimeOf(bytes, fallback)
  await storage.put(key, bytes, {
    httpMetadata: { contentType: mime },
    customMetadata: { task: taskId },
  })
  return { mime, bytes: bytes.length, facts: factsOf(bytes) } satisfies Saved
}

async function putStream(key: string, taskId: string, url: string): Promise<Saved> {
  const head = await headOf(url)
  const response = await download(url)
  const body = okBody(response)
  const fallback = response.headers.get("content-type")?.split(";")[0] ?? "application/octet-stream"
  const length = Number(response.headers.get("content-length"))
  if (!length) return putBytes(key, taskId, new Uint8Array(await response.arrayBuffer()), fallback)
  const mime = mimeOf(head, fallback)
  await storage.put(key, body, {
    httpMetadata: { contentType: mime },
    customMetadata: { task: taskId },
  })
  let facts = factsOf(head)
  if (mime.startsWith("video/") && facts.durationMs === undefined && length > HEAD_BYTES) {
    const tail = await storage.get(key, { range: { suffix: TAIL_BYTES } })
    if (tail) facts = factsOf(joined([head, new Uint8Array(await tail.arrayBuffer())]))
  }
  return { mime, bytes: length, facts }
}

async function store(taskId: string, output: Output): Promise<Stored> {
  const id = randomId()
  const { asset } = output
  const saved =
    asset.kind === "inline"
      ? await putBytes(outputKey(id), taskId, bytesOfBase64(asset.base64), asset.mime)
      : await putStream(outputKey(id), taskId, asset.url)
  return {
    id,
    mime: saved.mime,
    bytes: saved.bytes,
    width: saved.facts.width ?? output.width,
    height: saved.facts.height ?? output.height,
    durationMs: saved.facts.durationMs ?? output.durationMs,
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
