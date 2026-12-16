import type { ParamSpec } from "./params"
import type { Pricing } from "./price"
import type { ProviderId } from "./provider"

export type MediaModality = "image" | "video" | "audio"

export type Modality = MediaModality | "decision"

export type ReferenceMedia = MediaModality | "document"

export type ImageCapability =
  | "text-to-image"
  | "image-edit"
  | "multi-reference"
  | "mask-edit"
  | "layer-decomposition"
  | "upscale"
  | "svg"
  | "video-to-image"
  | "web-search"

export type VideoCapability =
  | "text-to-video"
  | "first-frame"
  | "first-last-frame"
  | "reference-to-video"
  | "video-edit"
  | "video-extend"
  | "web-search"

export type AudioCapability = "text-to-audio" | "reference-to-audio" | "multi-turn"

export type DecisionCapability = "noul" | "choice" | "score"

export type Capability = ImageCapability | VideoCapability | AudioCapability | DecisionCapability

type Modal =
  | { modality: "image"; capabilities: ImageCapability[] }
  | { modality: "video"; capabilities: VideoCapability[] }
  | { modality: "audio"; capabilities: AudioCapability[] }
  | { modality: "decision"; capabilities: DecisionCapability[] }

export type ApiId =
  | "ark-audio"
  | "ark-images"
  | "ark-video"
  | "openai-images"
  | "gemini-audio"
  | "gemini-decision"
  | "gemini-image"
  | "midjourney"
  | "minimax-video"
  | "suno-music"

export type Mode = "layers" | "edit" | "upscale" | "svg" | "transparent"

export type Maker = "openai" | "google" | "midjourney" | "minimax" | "suno" | "bytedance"

type Entry = {
  id: string
  apiModel?: string
  provider: ProviderId
  maker: Maker
  name: string
}

export type Model = Entry &
  Modal & {
    api: ApiId
    params: ParamSpec
    price: Pricing | null
    maxReferences?: number
    referenceMedia?: readonly ReferenceMedia[]
    referenceMimes?: readonly string[]
    outputsPerRun?: number
    guide?: string
    framesAlone?: true
    mode?: Mode
  }

export const hasCapability = (model: Model, capability: Capability) =>
  (model.capabilities as readonly Capability[]).includes(capability)

export const apiModelOf = (model: Model) => model.apiModel ?? model.id

export const maxRunsOf = (model: Model) =>
  model.modality === "decision" || model.mode === "upscale" || (model.outputsPerRun ?? 1) > 1
    ? 1
    : 4

export type PromptUse = "required" | "optional" | "none"

const MODES: Record<Mode, { prompt: PromptUse; needsSource: boolean }> = {
  layers: { prompt: "optional", needsSource: true },
  edit: { prompt: "required", needsSource: true },
  upscale: { prompt: "none", needsSource: true },
  svg: { prompt: "required", needsSource: false },
  transparent: { prompt: "required", needsSource: false },
}

export const promptUseOf = (model: Model): PromptUse =>
  model.modality === "decision" ? "optional" : model.mode ? MODES[model.mode].prompt : "required"

export const needsSourceOf = (model: Model) =>
  model.mode !== undefined && MODES[model.mode].needsSource
