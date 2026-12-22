import type { Model } from "../lib/model"
import { ASPECT_RATIOS, type ParamSpec, type Quality, ratioOf } from "../lib/params"
import type { Pricing, Rate, Rates } from "../lib/price"
import { outputTokens } from "../lib/gpt-image"
import type { Provider } from "../lib/provider"
import happywanGuide from "../guides/happywan.md?raw"
import kling45Guide from "../guides/kling-4-5.md?raw"
import midjourney9Guide from "../guides/midjourney-9.md?raw"
import minimaxH3Guide from "../guides/minimax-h3.md?raw"
import niji8Guide from "../guides/niji-8.md?raw"
import sunoGuide from "../guides/suno.md?raw"

export const tuzi: Provider = {
  id: "tuzi",
  name: "Tu-zi",
  baseUrl: "https://api.tu-zi.com",
  keyEnv: "TUZI_API_KEY",
}

function gptImageParams(quality: readonly Quality[]): ParamSpec {
  return {
    aspectRatio: { options: ASPECT_RATIOS, default: "16:9" },
    quality: { options: quality, default: "medium" },
    count: { min: 1, max: 10, step: 1, default: 1 },
  }
}

const usd = (amount: number): Rate => ({ amount, currency: "USD" })
const cny = (amount: number): Rate => ({ amount, currency: "CNY" })

const gptImageOutputPrice = (model: "gpt-image-2.5" | "gpt-image-2.6"): Pricing => ({
  per: "million-tokens",
  rates: usd(30),
  tokensOf: ({ aspectRatio, quality }) => {
    const ratio = ratioOf(aspectRatio)
    return ratio && quality ? outputTokens(model, ratio, quality) : null
  },
})

const gptImage2Price: Pricing = {
  per: "output",
  rates: { by: "quality", rates: { low: usd(0.006), medium: usd(0.053), high: usd(0.211) } },
}

const midjourneyModel = (id: string, name: string, flag: string, guide: string): Model => ({
  id,
  apiModel: flag,
  provider: "tuzi",
  maker: "midjourney",
  name,
  modality: "image",
  api: "midjourney",
  capabilities: ["text-to-image", "multi-reference"],
  params: {},
  outputsPerRun: 4,
  guide,
  price: { per: "call", rates: cny(0.15) },
})

const kling45 = {
  provider: "tuzi",
  maker: "kuaishou",
  modality: "video",
  api: "kling-video",
  guide: kling45Guide,
} as const

const klingModels: Model[] = [
  {
    ...kling45,
    id: "kling-4.5-preview",
    name: "Kling 4.5 Preview",
    capabilities: ["text-to-video", "first-frame", "first-last-frame"],
    params: {
      aspectRatio: { options: ["16:9", "4:3", "1:1", "3:4", "9:16", "21:9"], default: "16:9" },
      resolution: { options: ["480p", "1080p"], default: "480p" },
      duration: { min: 4, max: 45, step: 1, default: 5 },
    },
    price: {
      per: "second",
      rates: { by: "resolution", rates: { "480p": cny(0.4), "1080p": cny(1.5) } },
    },
  },
  {
    ...kling45,
    id: "kling-4.5-preview:final",
    apiModel: "kling-4.5-preview",
    mode: "final",
    name: "Kling 4.5 Preview Final",
    capabilities: ["draft-to-final"],
    params: {},
    maxReferences: 1,
    price: { per: "second", rates: cny(1.5) },
  },
]

const happywanRates = {
  by: "resolution",
  rates: { "480p": cny(0.3), "720p": cny(0.6), "1080p": cny(1.2) },
} as const satisfies Rates

const happywan = {
  provider: "tuzi",
  maker: "alibaba",
  modality: "video",
  api: "happywan-video",
  guide: happywanGuide,
  price: { per: "second", rates: happywanRates, inputVideoSecond: happywanRates },
} as const

const happywanControls = {
  resolution: { options: ["480p", "720p", "1080p"], default: "720p" },
  format: { options: ["mp4", "mov"], default: "mp4" },
  audio: { default: true },
  lastFrame: { default: false },
  watermark: { default: false },
} satisfies ParamSpec

const happywanDuration = { min: 2, max: 45, step: 1, default: 5 }

const happywanModels: Model[] = [
  {
    ...happywan,
    id: "happywan",
    name: "HappyWan",
    capabilities: [
      "text-to-video",
      "first-frame",
      "last-frame",
      "first-last-frame",
      "reference-to-video",
    ],
    params: {
      ...happywanControls,
      aspectRatio: {
        options: ["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
        default: "adaptive",
      },
      duration: happywanDuration,
    },
    maxReferences: 70,
    framesAlone: true,
  },
  {
    ...happywan,
    id: "happywan:edit",
    apiModel: "happywan",
    mode: "edit",
    name: "HappyWan Edit",
    capabilities: ["video-edit"],
    params: happywanControls,
    maxReferences: 70,
  },
  {
    ...happywan,
    id: "happywan:extend",
    apiModel: "happywan",
    mode: "extend",
    name: "HappyWan Extend",
    capabilities: ["video-extend"],
    params: { ...happywanControls, duration: happywanDuration },
    maxReferences: 10,
  },
]

export const tuziModels: Model[] = [
  {
    id: "gpt-image-2",
    provider: "tuzi",
    maker: "openai",
    name: "GPT Image 2",
    modality: "image",
    api: "openai-images",
    capabilities: ["text-to-image", "image-edit", "multi-reference", "mask-edit"],
    params: gptImageParams(["low", "medium", "high"]),
    price: gptImage2Price,
  },
  {
    id: "gpt-image-2.5-flare",
    provider: "tuzi",
    maker: "openai",
    name: "GPT Image 2.5 Flare",
    modality: "image",
    api: "openai-images",
    capabilities: ["text-to-image", "image-edit", "multi-reference", "mask-edit"],
    params: gptImageParams(["low", "medium", "high", "xhigh", "max"]),
    price: gptImageOutputPrice("gpt-image-2.5"),
  },
  {
    id: "gpt-image-2.5-sunburst",
    provider: "tuzi",
    maker: "openai",
    name: "GPT Image 2.5 Sunburst",
    modality: "image",
    api: "openai-images",
    capabilities: ["text-to-image", "image-edit", "multi-reference", "mask-edit"],
    params: gptImageParams(["low", "medium", "high", "xhigh", "max"]),
    price: gptImageOutputPrice("gpt-image-2.5"),
  },
  {
    id: "gpt-image-2.6-flare",
    provider: "tuzi",
    maker: "openai",
    name: "GPT Image 2.6 Flare",
    modality: "image",
    api: "openai-images",
    capabilities: ["text-to-image", "image-edit", "multi-reference", "mask-edit"],
    params: {
      ...gptImageParams(["low", "medium", "high", "xhigh", "max"]),
      complexity: { options: ["low", "medium", "high"], default: "high" },
    },
    price: gptImageOutputPrice("gpt-image-2.6"),
  },
  {
    id: "gpt-image-2.6-sunburst",
    provider: "tuzi",
    maker: "openai",
    name: "GPT Image 2.6 Sunburst",
    modality: "image",
    api: "openai-images",
    capabilities: ["text-to-image", "image-edit", "multi-reference", "mask-edit"],
    params: {
      ...gptImageParams(["low", "medium", "high", "xhigh", "max"]),
      complexity: { options: ["low", "medium", "high"], default: "high" },
    },
    price: gptImageOutputPrice("gpt-image-2.6"),
  },
  midjourneyModel("midjourney-9", "Midjourney V9", "--v 9", midjourney9Guide),
  midjourneyModel("niji-8", "Niji 8", "--niji 8", niji8Guide),
  {
    id: "MiniMax-H3",
    provider: "tuzi",
    maker: "minimax",
    name: "MiniMax-H3",
    modality: "video",
    api: "minimax-video",
    capabilities: ["text-to-video", "first-frame", "first-last-frame", "reference-to-video"],
    params: {
      aspectRatio: { options: ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"], default: "16:9" },
      resolution: { options: ["768p", "2K"], default: "768p" },
      duration: { min: 4, max: 15, step: 1, default: 5 },
    },
    price: {
      per: "second",
      rates: { by: "resolution", rates: { "768p": usd(0.08), "2K": usd(0.13) } },
    },
    framesAlone: true,
    guide: minimaxH3Guide,
  },
  ...klingModels,
  ...happywanModels,
  {
    id: "chirp-hawk",
    provider: "tuzi",
    maker: "suno",
    name: "Suno v6",
    modality: "audio",
    api: "suno-music",
    capabilities: ["text-to-audio"],
    params: {},
    guide: sunoGuide,
    price: null,
  },
]
