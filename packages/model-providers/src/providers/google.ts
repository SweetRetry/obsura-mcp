import geminiDecision2Guide from "../guides/gemini-decision-2.md?raw"
import lyria4Guide from "../guides/lyria-4.md?raw"
import nanoBanana3Guide from "../guides/nano-banana-3.md?raw"
import type { Model } from "../lib/model"
import type {
  AudioFormat,
  Choice,
  MediaResolution,
  Quality,
  Resolution,
  Shape,
} from "../lib/params"
import type { Pricing, Rate } from "../lib/price"
import type { Provider } from "../lib/provider"

export const google: Provider = {
  id: "google",
  name: "Google AI Studio",
  baseUrl: "https://generativelanguage.googleapis.com",
  keyEnv: "GOOGLE_AI_STUDIO_API_KEY",
  keyHeader: "x-goog-api-key",
}

const usd = (amount: number): Rate => ({ amount, currency: "USD" })

const IMAGE_RATES = {
  "1K": usd(0.0336),
  "2K": usd(0.0504),
  "4K": usd(0.113),
  "8K": usd(0.3402),
}

const perImage = (...tiers: (keyof typeof IMAGE_RATES)[]): Pricing => ({
  per: "output",
  rates: {
    by: "resolution",
    rates: Object.fromEntries(tiers.map((tier) => [tier, IMAGE_RATES[tier]])),
  },
})

const aspectRatio: Choice<Shape> = {
  options: [
    "1:1",
    "2:3",
    "3:2",
    "3:4",
    "4:3",
    "4:5",
    "5:4",
    "9:16",
    "16:9",
    "21:9",
    "4:1",
    "1:4",
    "8:1",
    "1:8",
    "adaptive",
  ],
  default: "adaptive",
}

const resolution = (...options: Resolution[]): Choice<Resolution> => ({
  options,
  default: options[0]!,
})

const DECISION_CONTEXT_TOKENS = 262_144

const DECISION_MIMES = [
  ...["png", "jpeg", "webp", "heic", "heif", "gif", "bmp", "tiff"].map((type) => `image/${type}`),
  ...[
    "wav",
    "mp3",
    "mpeg",
    "aiff",
    "aac",
    "ogg",
    "flac",
    "m4a",
    "opus",
    "webm",
    "l16",
    "alaw",
    "mulaw",
  ].map((type) => `audio/${type}`),
  ...["mp4", "mpeg", "mov", "avi", "webm", "wmv", "x-flv", "3gpp"].map((type) => `video/${type}`),
  "application/pdf",
]

const quality: Choice<Quality> = { options: ["low", "medium", "high"], default: "medium" }

const nanoBanana3 = {
  apiModel: "gemini-nano-banana-3",
  provider: "google",
  maker: "google",
  modality: "image",
  api: "gemini-image",
  guide: nanoBanana3Guide,
} as const

export const googleModels: Model[] = [
  {
    ...nanoBanana3,
    id: "gemini-nano-banana-3",
    name: "Nano Banana 3",
    capabilities: [
      "text-to-image",
      "image-edit",
      "multi-reference",
      "mask-edit",
      "video-to-image",
      "web-search",
    ],
    params: {
      aspectRatio,
      resolution: resolution("1K", "2K", "4K", "8K"),
      quality,
      webSearch: { default: false },
    },
    maxReferences: 14,
    price: perImage("1K", "2K", "4K", "8K"),
  },
  {
    ...nanoBanana3,
    id: "gemini-nano-banana-3:transparent",
    mode: "transparent",
    name: "Nano Banana 3 Transparent",
    capabilities: ["text-to-image", "image-edit", "multi-reference"],
    params: { aspectRatio, resolution: resolution("1K", "2K", "4K", "8K"), quality },
    maxReferences: 14,
    price: perImage("1K", "2K", "4K", "8K"),
  },
  {
    ...nanoBanana3,
    id: "gemini-nano-banana-3:layers",
    mode: "layers",
    name: "Nano Banana 3 Layers",
    capabilities: ["layer-decomposition"],
    params: {
      resolution: resolution("1K", "2K", "4K"),
      layers: { min: 3, max: 6, step: 1, default: 3 },
      quality,
    },
    maxReferences: 1,
    price: perImage("1K", "2K", "4K"),
  },
  {
    ...nanoBanana3,
    id: "gemini-nano-banana-3:svg",
    mode: "svg",
    name: "Nano Banana 3 SVG",
    capabilities: ["svg"],
    params: { aspectRatio, resolution: resolution("1K", "2K", "4K"), quality },
    maxReferences: 1,
    outputsPerRun: 2,
    price: {
      per: "call",
      rates: {
        by: "resolution",
        rates: { "1K": usd(0.12), "2K": usd(0.14), "4K": usd(0.21) },
      },
    },
  },
  {
    ...nanoBanana3,
    id: "gemini-nano-banana-3:upscale",
    mode: "upscale",
    name: "Nano Banana 3 Upscale",
    capabilities: ["upscale"],
    params: { resolution: resolution("2K", "4K", "8K") },
    maxReferences: 1,
    price: perImage("2K", "4K", "8K"),
  },
  {
    id: "lyria-4",
    provider: "google",
    maker: "google",
    name: "Lyria 4",
    modality: "audio",
    api: "gemini-audio",
    capabilities: ["text-to-audio", "reference-to-audio", "multi-turn"],
    params: { format: { options: ["mp3", "wav"] as readonly AudioFormat[], default: "mp3" } },
    maxReferences: 2,
    referenceMedia: ["audio"],
    guide: lyria4Guide,
    price: { per: "call", rates: usd(0.1) },
  },
  {
    id: "gemini-decision-2",
    provider: "google",
    maker: "google",
    name: "Gemini Decision 2",
    modality: "decision",
    api: "gemini-decision",
    capabilities: ["noul", "choice", "score"],
    params: {
      mediaResolution: {
        options: ["auto", "low", "medium", "high", "ultra_high"] as readonly MediaResolution[],
        default: "auto",
      },
    },
    referenceMimes: DECISION_MIMES,
    guide: geminiDecision2Guide,
    price: { per: "million-tokens", rates: usd(0.1), tokensOf: () => DECISION_CONTEXT_TOKENS },
  },
]
