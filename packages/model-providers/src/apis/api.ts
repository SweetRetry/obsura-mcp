import type { ResolvedInput } from "../lib/input"
import type { MediaModel } from "../lib/model"
import type { Outcome } from "../lib/result"

export type Body =
  | { kind: "json"; value: unknown }
  | { kind: "multipart"; fields: Record<string, string>; files: { field: string; url: string }[] }

export type HttpCall = { method: "GET" | "POST"; path: string; body?: Body; answer?: "sse" }

export type Adapter = {
  submit(model: MediaModel, input: ResolvedInput): HttpCall
  read(response: unknown): Outcome
  poll?: {
    call(taskId: string): HttpCall
    read(response: unknown): Outcome
  }
}

export const json = (value: unknown): Body => ({ kind: "json", value })

export function answerOf(call: HttpCall, text: string): unknown {
  if (call.answer !== "sse") return JSON.parse(text)
  return text
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => JSON.parse(line.slice("data:".length)))
}

export const unreadable = (what: string, error: { message: string }): Outcome => ({
  state: "failed",
  reason: `Unreadable ${what} response: ${error.message}`,
})
