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
  | "last-frame"
  | "first-last-frame"
  | "reference-to-video"
  | "video-edit"
  | "video-extend"
  | "draft-to-final"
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
  | "happywan-video"
  | "kling-video"
  | "midjourney"
  | "minimax-video"
  | "suno-music"

export type Mode = "layers" | "edit" | "extend" | "final" | "upscale" | "svg" | "transparent"

export type Maker =
  | "openai"
  | "google"
  | "midjourney"
  | "minimax"
  | "suno"
  | "bytedance"
  | "alibaba"
  | "kuaishou"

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
    skill?: string
    framesAlone?: true
    mode?: Mode
  }

export const hasCapability = (model: Model, capability: Capability) =>
  (model.capabilities as readonly Capability[]).includes(capability)

export const apiModelOf = (model: Model) => model.apiModel ?? model.id

export const maxRunsOf = (model: Model) =>
  model.modality === "decision" ||
  (model.mode && MODES[model.mode].single) ||
  (model.outputsPerRun ?? 1) > 1
    ? 1
    : 4

export type PromptUse = "required" | "optional" | "none"

const MODES: Record<Mode, { prompt: PromptUse; needsSource: boolean; single?: true }> = {
  layers: { prompt: "optional", needsSource: true },
  edit: { prompt: "required", needsSource: true },
  extend: { prompt: "required", needsSource: true },
  final: { prompt: "none", needsSource: true, single: true },
  upscale: { prompt: "none", needsSource: true, single: true },
  svg: { prompt: "required", needsSource: false },
  transparent: { prompt: "required", needsSource: false },
}

export const promptUseOf = (model: Model): PromptUse =>
  model.modality === "decision" ? "optional" : model.mode ? MODES[model.mode].prompt : "required"

export function sourceOf(model: Model): "video" | "reference" | undefined {
  if (!model.mode || !MODES[model.mode].needsSource) return undefined
  return model.modality === "video" ? "video" : "reference"
}
