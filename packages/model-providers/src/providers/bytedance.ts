import seedAudioGuide from "../guides/seed-audio.md?raw"
import type { MediaModel } from "../lib/model"
import { ASPECT_RATIOS, type Params, type ParamSpec, type Resolution } from "../lib/params"
import type { Pricing, Rate, Rates } from "../lib/price"
import type { Provider } from "../lib/provider"

export const bytedance: Provider = {
  id: "bytedance",
  name: "ByteDance",
  baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
  keyEnv: "ARK_API_KEY",
}

function imageParams(resolutions: readonly Resolution[], resolution: Resolution = "2K"): ParamSpec {
  return {
    aspectRatio: { options: ASPECT_RATIOS, default: "16:9" },
    resolution: { options: resolutions, default: resolution },
  }
}

const cny = (amount: number): Rate => ({ amount, currency: "CNY" })

type ByResolution = Partial<Record<Resolution, number>>

const byResolution = (amounts: ByResolution): Rates => ({
  by: "resolution",
  rates: Object.fromEntries(
    Object.entries(amounts).map(([resolution, amount]) => [resolution, cny(amount)])
  ),
})

const seedream55Price: Pricing = {
  per: "output",
  rates: byResolution({ "1K": 0.13, "1.5K": 0.13, "2K": 0.23 }),
  referenceImage: cny(0.05),
}

const SEEDANCE_PIXELS: ByResolution = { "480p": 864 * 496, "720p": 1112 * 834 }

function seedanceTokens({ resolution, duration }: Partial<Params>) {
  const pixels = resolution && SEEDANCE_PIXELS[resolution]
  if (!pixels || !duration) return null
  return Math.ceil((pixels * (24 * duration + 1)) / 1024)
}

const seedancePrice = (rates: ByResolution, videoIn?: ByResolution): Pricing => ({
  per: "million-tokens",
  rates: byResolution(rates),
  ...(videoIn && { videoIn: byResolution(videoIn) }),
  tokensOf: seedanceTokens,
})

type SeedanceFamily = {
  id: string
  name: string
  resolutions: Resolution[]
  maxDuration: number
  maxReferences: number
  rates: ByResolution
  videoInRates: ByResolution
  taskTypes: boolean
}

function seedance(family: SeedanceFamily): MediaModel[] {
  const { id, name, resolutions, maxDuration, maxReferences, taskTypes } = family
  const shared = {
    provider: "bytedance",
    modality: "video",
    api: "ark-video",
    maxReferences,
  } as const
  const controls = {
    resolution: { options: resolutions, default: "720p" },
    watermark: { default: false },
    audio: { default: true },
    lastFrame: { default: false },
  } satisfies ParamSpec
  const plain: MediaModel = {
    ...shared,
    id,
    name,
    capabilities: [
      "text-to-video",
      "first-frame",
      "first-last-frame",
      "reference-to-video",
      "video-extend",
      ...(taskTypes ? [] : (["video-edit"] as const)),
      "web-search",
    ],
    params: {
      ...controls,
      aspectRatio: {
        options: ["16:9", "4:3", "1:1", "3:4", "9:16", "21:9", "adaptive"],
        default: "adaptive",
      },
      duration: { min: 4, max: maxDuration, step: 1, default: 5 },
    },
    price: seedancePrice(family.rates, family.videoInRates),
  }
  if (!taskTypes) return [plain]
  const edit: MediaModel = {
    ...shared,
    id: `${id}:edit`,
    apiModel: id,
    mode: "edit",
    name: `${name} Edit`,
    capabilities: ["video-edit"],
    params: controls,
    price: seedancePrice(family.videoInRates),
  }
  return [plain, edit]
}

export const bytedanceModels: MediaModel[] = [
  {
    id: "doubao-seedream-5-5-261028",
    provider: "bytedance",
    name: "Seedream 5.5",
    modality: "image",
    api: "ark-images",
    capabilities: ["text-to-image", "image-edit", "multi-reference"],
    params: { ...imageParams(["1K", "1.5K", "2K"]), transparent: { default: false } },
    maxReferences: 10,
    price: seedream55Price,
  },
  {
    id: "doubao-seedream-5-5-261028:layers",
    apiModel: "doubao-seedream-5-5-261028",
    mode: "layers",
    provider: "bytedance",
    name: "Seedream 5.5 Layers",
    modality: "image",
    api: "ark-images",
    capabilities: ["layer-decomposition"],
    params: {
      resolution: { options: ["1K", "1.5K", "2K"], default: "2K" },
      layers: { min: 2, max: 100, step: 1, default: 30 },
      textRecognition: { default: false },
    },
    maxReferences: 1,
    price: seedream55Price,
  },
  {
    id: "doubao-seedream-5-0-pro-260628",
    provider: "bytedance",
    name: "Seedream 5.0 Pro",
    modality: "image",
    api: "ark-images",
    capabilities: ["text-to-image", "image-edit", "multi-reference"],
    params: imageParams(["1K", "1.5K", "2K"], "1.5K"),
    maxReferences: 10,
    price: { per: "output", rates: byResolution({ "1K": 0.3, "1.5K": 0.3, "2K": 0.6 }) },
  },
  {
    id: "doubao-seedream-5-0-flash-260915",
    provider: "bytedance",
    name: "Seedream 5.0 Flash",
    modality: "image",
    api: "ark-images",
    capabilities: ["text-to-image", "image-edit", "multi-reference"],
    params: imageParams(["1K", "1.5K", "2K"]),
    price: { per: "output", rates: cny(0.12) },
  },
  {
    id: "doubao-seedream-5-0-260128",
    provider: "bytedance",
    name: "Seedream 5.0 Lite",
    modality: "image",
    api: "ark-images",
    capabilities: [
      "text-to-image",
      "image-edit",
      "multi-reference",
      "sequential-images",
      "web-search",
    ],
    params: { ...imageParams(["1K", "2K", "3K", "4K"]), sequential: { default: false } },
    maxReferences: 14,
    price: { per: "output", rates: cny(0.22) },
  },
  ...seedance({
    id: "doubao-seedance-2-5-260628",
    name: "Seedance 2.5",
    resolutions: ["480p", "720p", "1080p", "4K"],
    maxDuration: 30,
    maxReferences: 50,
    rates: { "480p": 70, "720p": 70, "1080p": 77, "4K": 31 },
    videoInRates: { "480p": 42, "720p": 42, "1080p": 46, "4K": 19 },
    taskTypes: true,
  }),
  ...seedance({
    id: "doubao-seedance-2-5-flash-261115",
    name: "Seedance 2.5 Flash",
    resolutions: ["480p", "720p"],
    maxDuration: 30,
    maxReferences: 20,
    rates: { "480p": 46, "720p": 46 },
    videoInRates: { "480p": 28, "720p": 28 },
    taskTypes: true,
  }),
  ...seedance({
    id: "doubao-seedance-2-0-260128",
    name: "Seedance 2.0",
    resolutions: ["480p", "720p", "1080p", "4K"],
    maxDuration: 15,
    maxReferences: 15,
    rates: { "480p": 46, "720p": 46, "1080p": 51, "4K": 26 },
    videoInRates: { "480p": 28, "720p": 28, "1080p": 31, "4K": 16 },
    taskTypes: false,
  }),
  ...seedance({
    id: "doubao-seedance-2-0-fast-260128",
    name: "Seedance 2.0 Fast",
    resolutions: ["480p", "720p"],
    maxDuration: 15,
    maxReferences: 15,
    rates: { "480p": 37, "720p": 37 },
    videoInRates: { "480p": 22, "720p": 22 },
    taskTypes: false,
  }),
  ...seedance({
    id: "doubao-seedance-2-0-mini-260615",
    name: "Seedance 2.0 Mini",
    resolutions: ["480p", "720p"],
    maxDuration: 15,
    maxReferences: 15,
    rates: { "480p": 23, "720p": 23 },
    videoInRates: { "480p": 14, "720p": 14 },
    taskTypes: false,
  }),
  {
    id: "doubao-seed-audio-1-5-261128",
    provider: "bytedance",
    name: "Seed Audio 1.5",
    modality: "audio",
    api: "ark-audio",
    capabilities: ["text-to-audio", "reference-to-audio"],
    params: { watermark: { default: false } },
    maxReferences: 7,
    guide: seedAudioGuide,
    price: { per: "minute", rates: cny(1), videoIn: cny(6) },
  },
]
