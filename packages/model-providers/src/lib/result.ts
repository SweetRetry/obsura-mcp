import { z } from "zod"

import type { Answers } from "./decision"
import type { MediaModality } from "./model"

export const storedFile = z.object({
  id: z.string(),
  mime: z.string(),
  bytes: z.number(),
  width: z.number().optional(),
  height: z.number().optional(),
  durationMs: z.number().optional(),
})

export type StoredFile = z.infer<typeof storedFile>

export type Asset = { kind: "url"; url: string } | { kind: "stored"; file: StoredFile }

export type Layer = { z: number; box: [number, number, number, number]; text?: string }

export type Output = {
  asset: Asset
  width?: number
  height?: number
  durationMs?: number
  layer?: Layer
  text?: string
  session?: string
}

export type Usage = { tokens?: number; seconds?: number }

export type GenerationResult =
  | { type: MediaModality; results: Output[]; usage?: Usage }
  | { type: "decision"; answers: Answers; usage?: Usage }

export type Outcome =
  | { state: "pending"; taskId: string; progress?: number }
  | { state: "done"; result: GenerationResult }
  | { state: "failed"; reason: string }
