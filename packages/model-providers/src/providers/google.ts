import type { MediaModel } from "../lib/model"
import type { Rate } from "../lib/price"
import type { Provider } from "../lib/provider"

export const google: Provider = {
  id: "google",
  name: "Google AI Studio",
  baseUrl: "https://generativelanguage.googleapis.com",
  keyEnv: "GOOGLE_AI_STUDIO_API_KEY",
  keyHeader: "x-goog-api-key",
}

const usd = (amount: number): Rate => ({ amount, currency: "USD" })

export const googleModels: MediaModel[] = [
  {
    id: "gemini-nano-banana-3",
    provider: "google",
    maker: "google",
    name: "Nano Banana 3",
    modality: "image",
    api: "gemini-image",
    capabilities: ["text-to-image", "image-edit", "multi-reference"],
    params: {
      aspectRatio: {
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
      },
      resolution: { options: ["1K", "2K", "4K"], default: "1K" },
    },
    maxReferences: 14,
    price: {
      per: "output",
      rates: {
        by: "resolution",
        rates: { "1K": usd(0.0336), "2K": usd(0.0504), "4K": usd(0.113) },
      },
    },
  },
  {
    id: "gemini-nano-banana-3:upscale",
    apiModel: "gemini-nano-banana-3",
    mode: "upscale",
    provider: "google",
    maker: "google",
    name: "Nano Banana 3 Upscale",
    modality: "image",
    api: "gemini-image",
    capabilities: ["upscale"],
    params: { resolution: { options: ["2K", "4K"], default: "2K" } },
    maxReferences: 1,
    price: {
      per: "output",
      rates: { by: "resolution", rates: { "2K": usd(0.0504), "4K": usd(0.113) } },
    },
  },
]
