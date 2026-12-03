import { env } from "cloudflare:workers"
import { storage } from "void/storage"

import { outputKey } from "./runs.server"

declare global {
  namespace Cloudflare {
    interface Env {
      IMAGES: ImagesBinding
    }
  }
}

const EDGE = 1024

export async function previewOf(id: string) {
  const object = await storage.get(outputKey(id))
  if (!object) return null
  const result = await env.IMAGES.input(object.body)
    .transform({ width: EDGE, height: EDGE, fit: "scale-down" })
    .output({ format: "image/webp", quality: 80 })
  return {
    data: await new Response(result.image({ encoding: "base64" })).text(),
    mimeType: result.contentType(),
  }
}
