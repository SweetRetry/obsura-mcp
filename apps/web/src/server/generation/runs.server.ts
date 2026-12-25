import type { Answers, Layer, Output, StoredFile, Usage } from "@workspace/model-providers"
import env from "@env"
import { storage } from "void/storage"

import { log } from "../log.server"
import { type Facts, factsOf, mimeOf } from "./facts"
import { boundedBytes, type Sink } from "./json-stream"
import type { Sent } from "./provider.server"

export type Stored = StoredFile & { layer?: Layer; text?: string; session?: string }

export type Deleted = { deleted: true }

export type Run =
  | { pending: string; undelivered?: string }
  | ({ stored: (Stored | Deleted)[] } & Usage)
  | ({ answers: Answers } & Usage)
  | { failed: string; billable?: true }
  | { lost: string }

type Delivered = Extract<Run, { stored: unknown } | { answers: Answers }>

export const deliveredOf = (runs: Run[]) =>
  runs.filter(
    (run): run is Delivered => ("stored" in run && run.stored.length > 0) || "answers" in run
  )

export const outputCountOf = (run: Delivered) => ("stored" in run ? run.stored.length : 1)

export const answersOf = (runs: Run[]) =>
  runs.find((run): run is Extract<Run, { answers: Answers }> => "answers" in run)?.answers ?? null

const everStoredOf = (runs: Run[]) => runs.flatMap((run) => ("stored" in run ? run.stored : []))

export const filesOf = (runs: Run[]) =>
  everStoredOf(runs).filter((file): file is Stored => !("deleted" in file))

export const deletedCountOf = (runs: Run[]) =>
  everStoredOf(runs).filter((file) => "deleted" in file).length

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
  "video/quicktime": "mov",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
}

const workerHome = () => `${env.BETTER_AUTH_URL}/f`
const publicHome = () => env.OUTPUTS_URL?.replace(/\/$/, "") ?? workerHome()

export const extensionOf = (mime: string) => EXT[mime] ?? "bin"

export const outputUrl = (file: { id: string; mime: string }) =>
  `${publicHome()}/${file.id}.${extensionOf(file.mime)}`

export function outputIdOfUrl(url: string) {
  const home = [publicHome(), workerHome()].find((prefix) => url.startsWith(`${prefix}/`))
  return home ? outputIdOf(url.slice(home.length + 1).split(/[?#]/)[0] ?? "") : null
}

const FETCH_TRIES = 3
const FETCH_MS = 120_000
const PART_BYTES = 8 * 1024 * 1024
const TAIL_BYTES = 512 * 1024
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

export const randomId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("")

const metadataOf = (mime: string, taskId: string) => ({
  httpMetadata: {
    contentType: mime,
    ...(mime === "image/svg+xml" && { contentDisposition: "attachment" }),
  },
  customMetadata: { task: taskId },
})

async function factsAfter(key: string, mime: string, facts: Facts, head: Uint8Array) {
  if (!mime.startsWith("video/") || facts.durationMs !== undefined) return facts
  const tail = await storage.get(key, { range: { suffix: TAIL_BYTES } })
  if (!tail) return facts
  const bytes = await boundedBytes(tail.body, TAIL_BYTES)
  const both = new Uint8Array(head.length + bytes.length)
  both.set(head)
  both.set(bytes, head.length)
  return { ...factsOf(both), ...facts }
}

export function openOutput(
  taskId: string,
  fallback = "application/octet-stream"
): Sink<StoredFile> {
  const id = randomId()
  const key = outputKey(id)
  const started = Date.now()
  const parts: R2UploadedPart[] = []
  let pending: Uint8Array[] = []
  let pendingBytes = 0
  let total = 0
  let upload: R2MultipartUpload | null = null
  let head: { bytes: Uint8Array; mime: string; facts: Facts } | null = null

  const describe = (bytes: Uint8Array) => {
    const mime = mimeOf(bytes, fallback)
    return { bytes: bytes.slice(0, 64 * 1024), mime, facts: factsOf(bytes) }
  }
  const take = (length: number) => {
    const bytes = new Uint8Array(length)
    let at = 0
    while (at < length) {
      const chunk = pending[0]!
      const used = Math.min(chunk.length, length - at)
      bytes.set(chunk.subarray(0, used), at)
      at += used
      if (used === chunk.length) pending.shift()
      else pending[0] = chunk.subarray(used)
    }
    pendingBytes -= length
    return bytes
  }
  const flush = async () => {
    const part = take(PART_BYTES)
    if (!upload) {
      head = describe(part)
      upload = await storage.createMultipartUpload(key, metadataOf(head.mime, taskId))
    }
    parts.push(await upload.uploadPart(parts.length + 1, part))
  }

  return {
    async write(bytes) {
      if (!bytes.length) return
      pending.push(bytes)
      pendingBytes += bytes.length
      total += bytes.length
      while (pendingBytes >= PART_BYTES) await flush()
    },
    async close() {
      const rest = take(pendingBytes)
      pending = []
      if (!upload) {
        head = describe(rest)
        await storage.put(key, rest, metadataOf(head.mime, taskId))
      } else {
        if (rest.length) parts.push(await upload.uploadPart(parts.length + 1, rest))
        await upload.complete(parts)
      }
      const { mime, bytes } = head!
      const facts = await factsAfter(key, mime, head!.facts, bytes)
      log("output.saved", {
        task: taskId,
        id,
        mime,
        bytes: total,
        parts: Math.max(parts.length, 1),
        ms: Date.now() - started,
      })
      return { id, mime, bytes: total, ...facts }
    },
    async abort() {
      await upload?.abort().catch(() => {})
    },
  }
}

export async function deleteOutputs(ids: string[]) {
  if (ids.length) await storage.delete(ids.map(outputKey))
}

async function saveUrl(taskId: string, url: string): Promise<StoredFile> {
  const response = await download(url)
  if (!response.ok || !response.body)
    throw new Error(`Fetching an output answered ${response.status}`)
  const sink = openOutput(taskId, response.headers.get("content-type")?.split(";")[0])
  const reader = response.body.getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return await sink.close()
      await sink.write(value)
    }
  } catch (error) {
    await sink.abort()
    await reader.cancel().catch(() => {})
    throw error
  }
}

async function store(taskId: string, output: Output): Promise<Stored> {
  const { asset } = output
  const file = asset.kind === "stored" ? asset.file : await saveUrl(taskId, asset.url)
  return {
    ...file,
    width: file.width ?? output.width,
    height: file.height ?? output.height,
    durationMs: file.durationMs ?? output.durationMs,
    ...(output.layer && { layer: output.layer }),
    ...(output.text && { text: output.text }),
    ...(output.session && { session: output.session }),
  }
}

export async function runOf(taskId: string, sent: Sent, providerTask?: string): Promise<Run> {
  if (sent.state === "pending") return { pending: sent.taskId }
  if (sent.state === "failed") return { failed: sent.reason }
  if (sent.state === "unknown") return { lost: sent.reason }
  if (sent.result.type === "decision") return { answers: sent.result.answers, ...sent.result.usage }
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
