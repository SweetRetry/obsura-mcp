import type { ParamSpec } from "./params"
import type { Pricing } from "./price"
import type { ProviderId } from "./provider"

export type MediaModality = "image" | "video" | "audio"

export type ImageCapability =
  | "text-to-image"
  | "image-edit"
  | "multi-reference"
  | "mask-edit"
  | "layer-decomposition"
  | "upscale"
  | "web-search"

export type VideoCapability =
  | "text-to-video"
  | "first-frame"
  | "first-last-frame"
  | "reference-to-video"
  | "video-edit"
  | "video-extend"
  | "web-search"

export type AudioCapability = "text-to-audio" | "reference-to-audio"

export type Capability = ImageCapability | VideoCapability | AudioCapability

type Modal =
  | { modality: "image"; capabilities: ImageCapability[] }
  | { modality: "video"; capabilities: VideoCapability[] }
  | { modality: "audio"; capabilities: AudioCapability[] }

export type ApiId =
  | "ark-audio"
  | "ark-images"
  | "ark-video"
  | "openai-images"
  | "gemini-image"
  | "image-task"
  | "midjourney"
  | "minimax-video"
  | "suno-music"

export type Mode = "layers" | "edit" | "upscale"

export type Maker = "openai" | "google" | "midjourney" | "minimax" | "suno" | "bytedance"

type Entry = {
  id: string
  apiModel?: string
  provider: ProviderId
  maker: Maker
  name: string
}

export type MediaModel = Entry &
  Modal & {
    api: ApiId
    params: ParamSpec
    price: Pricing | null
    maxReferences?: number
    outputsPerRun?: number
    guide?: string
    framesAlone?: true
    mode?: Mode
  }

export const hasCapability = (model: MediaModel, capability: Capability) =>
  (model.capabilities as readonly Capability[]).includes(capability)

export const apiModelOf = (model: MediaModel) => model.apiModel ?? model.id

export const maxRunsOf = (model: MediaModel) =>
  model.mode === "upscale" || (model.outputsPerRun ?? 1) > 1 ? 1 : 4

export type PromptUse = "required" | "optional" | "none"

const PROMPT_USE: Record<Mode, PromptUse> = {
  layers: "optional",
  edit: "required",
  upscale: "none",
}

export const promptUseOf = (model: MediaModel): PromptUse =>
  model.mode ? PROMPT_USE[model.mode] : "required"
