import { env } from "cloudflare:workers"
import { storage } from "void/storage"

import { edgeCache, runInBackground } from "../edge-cache.server"
import { outputKey } from "./runs.server"

declare global {
  namespace Cloudflare {
    interface Env {
      IMAGES: ImagesBinding
    }
  }
}

const EDGE = 1024
const IMMUTABLE = "public, max-age=31536000, immutable"

export async function previewOf(id: string) {
  const cache = edgeCache()
  const cacheKey = cache
    ? new Request(`https://preview.obsura.internal/o/${id}?w=${EDGE}`, { method: "GET" })
    : undefined

  if (cache && cacheKey) {
    const cached = await cache.match(cacheKey)
    if (cached) {
      return {
        data: await cached.text(),
        mimeType: cached.headers.get("x-preview-mime") ?? "image/webp",
      }
    }
  }

  const object = await storage.get(outputKey(id))
  if (!object) return null
  const result = await env.IMAGES.input(object.body)
    .transform({ width: EDGE, height: EDGE, fit: "scale-down" })
    .output({ format: "image/webp", quality: 80 })
  const data = await new Response(result.image({ encoding: "base64" })).text()
  const mimeType = result.contentType()

  if (cache && cacheKey) {
    runInBackground(
      cache.put(
        cacheKey,
        new Response(data, {
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "x-preview-mime": mimeType,
            "cache-control": IMMUTABLE,
          },
        })
      )
    )
  }

  return { data, mimeType }
}
