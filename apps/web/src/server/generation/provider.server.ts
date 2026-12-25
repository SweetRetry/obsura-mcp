import {
  apiOf,
  type HttpCall,
  type Model,
  type Outcome,
  type Provider,
  providerOf,
  type ResolvedInput,
  type StoredFile,
} from "@workspace/model-providers"
import env from "@env"
import { storage } from "void/storage"

import { log, warn } from "../log.server"
import { boundedBytes, readJson } from "./json-stream"
import {
  deleteOutputs,
  extensionOf,
  openOutput,
  outputIdOfUrl,
  outputKey,
  randomId,
} from "./runs.server"

const REQUEST_MS = 8 * 60_000
const REFERENCE_MS = 120_000
const ERROR_BYTES = 64 * 1024
const NEVER_CONNECTED = new Set([521, 523, 525, 526])

export type Sent = Outcome | { state: "unknown"; reason: string }

type Unreached = { state: "unreached"; reason: string }

type Answer = { ok: unknown; files: StoredFile[] } | Sent | Unreached

const keyOf = (keyEnv: string) =>
  ({
    ARK_API_KEY: env.ARK_API_KEY,
    GOOGLE_AI_STUDIO_API_KEY: env.GOOGLE_AI_STUDIO_API_KEY,
    TUZI_API_KEY: env.TUZI_API_KEY,
  })[keyEnv]

const authOf = (provider: Provider, key: string): Record<string, string> =>
  provider.keyHeader ? { [provider.keyHeader]: key } : { authorization: `Bearer ${key}` }

export const configured = (provider: { keyEnv: string }) => !!keyOf(provider.keyEnv)

type Source = { stream: ReadableStream<Uint8Array>; size?: number; type: string }

async function sourceOf(url: string): Promise<Source | { failed: string }> {
  const id = outputIdOfUrl(url)
  if (id) {
    const object = await storage.get(outputKey(id))
    if (!object) return { failed: `${url} is not a stored output.` }
    const type = object.httpMetadata?.contentType ?? "application/octet-stream"
    return { stream: object.body, size: object.size, type }
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(REFERENCE_MS) }).catch(() => null)
  if (!response?.ok || !response.body)
    return { failed: `${url} could not be fetched (${response?.status ?? "no answer"}).` }
  return {
    stream: response.body,
    size: Number(response.headers.get("content-length")) || undefined,
    type: response.headers.get("content-type")?.split(";")[0] ?? "application/octet-stream",
  }
}

async function pump(pieces: (Uint8Array | Source)[], writable: WritableStream<Uint8Array>) {
  try {
    for (const piece of pieces) {
      if (piece instanceof Uint8Array) {
        const writer = writable.getWriter()
        await writer.write(piece)
        writer.releaseLock()
      } else await piece.stream.pipeTo(writable, { preventClose: true })
    }
    await writable.close()
  } catch (error) {
    await writable.abort(error).catch(() => {})
  }
}

function multipartOf(fields: Record<string, string>, files: { field: string; source: Source }[]) {
  const boundary = `obsura-${randomId()}`
  const encoder = new TextEncoder()
  const pieces: (Uint8Array | Source)[] = [
    ...Object.entries(fields).map(([name, value]) =>
      encoder.encode(
        `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`
      )
    ),
    ...files.flatMap(({ field, source }, index) => [
      encoder.encode(
        `--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="reference-${index}.${extensionOf(source.type)}"\r\nContent-Type: ${source.type}\r\n\r\n`
      ),
      source,
      encoder.encode("\r\n"),
    ]),
    encoder.encode(`--${boundary}--\r\n`),
  ]
  const sizes = pieces.map((piece) => (piece instanceof Uint8Array ? piece.length : piece.size))
  const length = sizes.every((size) => size !== undefined)
    ? sizes.reduce((sum, size) => sum + size, 0)
    : undefined
  const { readable, writable } =
    length === undefined
      ? new TransformStream<Uint8Array, Uint8Array>()
      : new FixedLengthStream(length)
  void pump(pieces, writable)
  return { body: readable, type: `multipart/form-data; boundary=${boundary}` }
}

async function bodyOf(
  call: HttpCall
): Promise<{ body?: BodyInit; type?: string } | { failed: string }> {
  if (!call.body) return {}
  if (call.body.kind === "json")
    return { body: JSON.stringify(call.body.value), type: "application/json" }
  const files = await Promise.all(
    call.body.files.map(async (file) => ({ field: file.field, source: await sourceOf(file.url) }))
  )
  const failed = files.find((file) => "failed" in file.source)
  if (failed) return failed.source as { failed: string }
  return multipartOf(call.body.fields, files as { field: string; source: Source }[])
}

async function errorOf(response: Response) {
  const text = response.body
    ? new TextDecoder().decode(await boundedBytes(response.body, ERROR_BYTES))
    : ""
  try {
    const body = JSON.parse(text) as { error?: { message?: string } | string; message?: string }
    const error = typeof body.error === "string" ? body.error : body.error?.message
    return (error ?? body.message ?? text).slice(0, 300)
  } catch {
    return text.slice(0, 300)
  }
}

async function send(
  model: Model,
  call: HttpCall,
  taskId: string,
  base64Paths: readonly (readonly string[])[]
): Promise<Answer> {
  const provider = providerOf(model.provider)
  const key = keyOf(provider.keyEnv)
  if (!key) return { state: "failed", reason: `${provider.name} is not configured.` }
  const built = await bodyOf(call)
  if ("failed" in built) return { state: "failed", reason: `A reference: ${built.failed}` }
  const { body, type } = built
  const fields = { task: taskId, provider: provider.id, model: model.id, path: call.path }
  const started = Date.now()
  let response: Response
  try {
    response = await fetch(`${provider.baseUrl}${call.path}`, {
      method: call.method,
      headers: { ...authOf(provider, key), ...(type && { "content-type": type }) },
      body,
      signal: AbortSignal.timeout(REQUEST_MS),
    })
  } catch (error) {
    warn("provider.unanswered", { ...fields, ms: Date.now() - started, error: String(error) })
    return { state: "unknown", reason: String(error) }
  }
  if (NEVER_CONNECTED.has(response.status)) {
    const reason = await errorOf(response)
    warn("provider.unreached", { ...fields, status: response.status, reason })
    return { state: "unreached", reason: `${provider.name} could not be reached: ${reason}` }
  }
  if (response.status >= 500 || response.status === 429) {
    const reason = await errorOf(response)
    warn("provider.busy", { ...fields, status: response.status, reason })
    return { state: "unknown", reason: `${provider.name} answered ${response.status}: ${reason}` }
  }
  if (!response.ok) {
    const reason = await errorOf(response)
    warn("provider.refused", { ...fields, status: response.status, reason })
    return { state: "failed", reason: `${provider.name} refused it: ${reason}` }
  }
  const files: StoredFile[] = []
  const open = () => {
    const sink = openOutput(taskId)
    return {
      ...sink,
      close: async () => {
        const file = await sink.close()
        files.push(file)
        return file
      },
    }
  }
  try {
    if (!response.body) throw new Error("The answer had no body")
    const read = await readJson(response.body, base64Paths, open)
    const bytes = files.reduce((sum, file) => sum + file.bytes, 0)
    log("provider.answered", { ...fields, ms: Date.now() - started, files: files.length, bytes })
    if ("value" in read) return { ok: read.value, files }
    await deleteOutputs(files.map((file) => file.id))
    return { state: "failed", reason: `${provider.name} sent an unreadable answer.` }
  } catch (error) {
    await deleteOutputs(files.map((file) => file.id))
    warn("provider.broke_off", { ...fields, ms: Date.now() - started, error: String(error) })
    return { state: "unknown", reason: `${provider.name}'s answer broke off: ${String(error)}` }
  }
}

async function settled(outcome: Outcome, files: StoredFile[]): Promise<Outcome> {
  const kept = new Set(
    outcome.state === "done" && "results" in outcome.result
      ? outcome.result.results.flatMap(({ asset }) =>
          asset.kind === "stored" ? [asset.file.id] : []
        )
      : []
  )
  await deleteOutputs(files.filter((file) => !kept.has(file.id)).map((file) => file.id))
  return outcome
}

export async function submitRun(model: Model, input: ResolvedInput, taskId: string): Promise<Sent> {
  const adapter = apiOf(model)
  const answer = await send(model, adapter.submit(model, input), taskId, adapter.base64Paths ?? [])
  if ("state" in answer && answer.state === "unreached")
    return { state: "failed", reason: answer.reason }
  return "ok" in answer ? settled(adapter.read(answer.ok), answer.files) : answer
}

export async function pollRun(model: Model, taskId: string, providerTask: string): Promise<Sent> {
  const adapter = apiOf(model)
  if (!adapter.poll) return { state: "unknown", reason: `${model.name} has no task to poll` }
  const answer = await send(
    model,
    adapter.poll.call(providerTask),
    taskId,
    adapter.base64Paths ?? []
  )
  if ("state" in answer && answer.state === "unreached")
    return { state: "unknown", reason: answer.reason }
  return "ok" in answer ? settled(adapter.poll.read(answer.ok), answer.files) : answer
}
