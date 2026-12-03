import type { MediaModality } from "./model"

/** Links from providers expire, or bytes come inline. The server copies either to storage, so no provider link is kept. */
export type Asset = { kind: "url"; url: string } | { kind: "inline"; mime: string; base64: string }

/** Where a decomposed layer sits on the source image, and the text it carries when recognized. `box` is `[left, top, right, bottom]` in pixels. */
export type Layer = { z: number; box: [number, number, number, number]; text?: string }

export type Output = {
  asset: Asset
  width?: number
  height?: number
  durationMs?: number
  layer?: Layer
}

/** What the provider reports it billed: tokens for a token price, seconds of output for a minute price. */
export type Usage = { tokens?: number; seconds?: number }

/** Every provider's answer in one shape. */
export type GenerationResult = {
  type: MediaModality
  results: Output[]
  usage?: Usage
}

/** Where a generation stands. A sync provider answers `done` or `failed` at once. An async one answers `pending` with a task to poll. */
export type Outcome =
  | { state: "pending"; taskId: string; progress?: number }
  | { state: "done"; result: GenerationResult }
  | { state: "failed"; reason: string }
