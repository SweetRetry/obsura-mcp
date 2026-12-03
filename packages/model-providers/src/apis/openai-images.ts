import { z } from "zod"
import { apiModelOf } from "../lib/model"

import { type AspectRatio, ratioOf } from "../lib/params"
import { dimensionsOf } from "../lib/gpt-image"
import type { Output } from "../lib/result"
import { type Adapter, json, unreadable } from "./api"

const response = z.object({
  data: z.array(z.object({ b64_json: z.string().optional(), url: z.string().optional() })),
})

function sizeOf(ratio: AspectRatio): string {
  const { width, height } = dimensionsOf(ratio)
  return `${width}x${height}`
}

const mimeOf = (base64: string) =>
  base64.startsWith("/9j/") ? "image/jpeg" : base64.startsWith("UklGR") ? "image/webp" : "image/png"

export const openaiImages: Adapter = {
  submit(model, { prompt, references, params }) {
    const ratio = ratioOf(params.aspectRatio)
    const options = {
      model: apiModelOf(model),
      prompt,
      ...(ratio && { size: sizeOf(ratio) }),
      ...(params.quality && { quality: params.quality }),
      ...(params.complexity && { complexity: params.complexity }),
      output_format: "png",
      ...(params.count !== undefined && { n: params.count }),
    }
    if (!references.length) {
      return { method: "POST", path: "/v1/images/generations", body: json(options) }
    }
    return {
      method: "POST",
      path: "/v1/images/edits",
      body: {
        kind: "multipart",
        fields: Object.fromEntries(
          Object.entries(options).map(([key, value]) => [key, String(value)])
        ),
        files: references.map((reference) => ({
          field: reference.role === "mask" ? "mask" : "image[]",
          url: reference.url,
        })),
      },
    }
  },
  read(body) {
    const parsed = response.safeParse(body)
    if (!parsed.success) return unreadable("OpenAI image", parsed.error)
    const results = parsed.data.data.flatMap(({ b64_json, url }): Output[] => {
      if (b64_json) return [{ asset: { kind: "inline", mime: mimeOf(b64_json), base64: b64_json } }]
      return url ? [{ asset: { kind: "url", url } }] : []
    })
    return results.length
      ? { state: "done", result: { type: "image", results } }
      : { state: "failed", reason: "No image" }
  },
}
