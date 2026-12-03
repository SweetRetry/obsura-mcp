import type { MediaModality } from "./model"

export type Asset = { kind: "url"; url: string } | { kind: "inline"; mime: string; base64: string }

export type Layer = { z: number; box: [number, number, number, number]; text?: string }

export type Output = {
  asset: Asset
  width?: number
  height?: number
  durationMs?: number
  layer?: Layer
}

export type Usage = { tokens?: number; seconds?: number }

export type GenerationResult = {
  type: MediaModality
  results: Output[]
  usage?: Usage
}

export type Outcome =
  | { state: "pending"; taskId: string; progress?: number }
  | { state: "done"; result: GenerationResult }
  | { state: "failed"; reason: string }
