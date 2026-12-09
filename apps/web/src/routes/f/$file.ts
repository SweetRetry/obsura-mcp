import { createFileRoute } from "@tanstack/react-router"
import { env } from "cloudflare:workers"
import { storage } from "void/storage"

import { edgeCache, runInBackground } from "@/server/edge-cache.server"
import { outputIdOf, outputKey } from "@/server/generation/runs.server"

declare global {
  namespace Cloudflare {
    interface Env {
      IMAGES: ImagesBinding
    }
  }
}

const IMMUTABLE = "public, max-age=31536000, immutable"
const THUMB_WIDTHS = new Set([160, 480, 1024])
const TRANSFORMABLE = new Set(["image/png", "image/jpeg", "image/webp", "image/avif"])

function parseWidth(raw: string | null): number | null {
  if (!raw) return null
  const width = Number(raw)
  return Number.isInteger(width) && THUMB_WIDTHS.has(width) ? width : null
}

function etagMatches(header: string | null, etag: string | null): boolean {
  if (!header || !etag) return false
  if (header.trim() === "*") return true
  const normalize = (value: string) => value.trim().replace(/^W\//, "")
  const target = normalize(etag)
  return header.split(",").some((candidate) => normalize(candidate) === target)
}

function baseHeaders(etag: string, download: boolean) {
  const headers = new Headers()
  headers.set("etag", etag)
  headers.set("x-content-type-options", "nosniff")
  headers.set("content-security-policy", "sandbox")
  headers.set("cache-control", IMMUTABLE)
  if (download) headers.set("content-disposition", "attachment")
  return headers
}

function cacheRequestOf(requestUrl: URL, width: number | null, download: boolean) {
  const canonical = new URL(requestUrl.pathname, requestUrl.origin)
  if (width !== null) canonical.searchParams.set("w", String(width))
  if (download) canonical.searchParams.set("download", "")
  return new Request(canonical.toString(), { method: "GET" })
}

function rangeBounds(range: R2Range, size: number) {
  if ("suffix" in range) {
    const length = Math.min(range.suffix, size)
    const offset = Math.max(0, size - length)
    return { offset, length }
  }
  const offset = range.offset ?? 0
  const length = range.length ?? Math.max(0, size - offset)
  return { offset, length }
}

function notModified(etag: string) {
  return new Response(null, {
    status: 304,
    headers: { etag, "cache-control": IMMUTABLE },
  })
}

async function handleGet(request: Request, file: string, headOnly: boolean) {
  const id = outputIdOf(file)
  if (!id) return new Response("Not found", { status: 404 })

  const url = new URL(request.url)
  const width = parseWidth(url.searchParams.get("w"))
  const download = url.searchParams.has("download")
  const hasRange = !headOnly && width === null && request.headers.has("range")
  const ifNoneMatch = request.headers.get("if-none-match")
  const key = outputKey(id)

  if (headOnly && width === null) {
    const head = await storage.head(key)
    if (!head) return new Response("Not found", { status: 404 })
    if (etagMatches(ifNoneMatch, head.httpEtag)) return notModified(head.httpEtag)
    const headers = baseHeaders(head.httpEtag, download)
    head.writeHttpMetadata(headers)
    headers.set("accept-ranges", "bytes")
    headers.set("content-length", String(head.size))
    return new Response(null, { status: 200, headers })
  }

  const cache = hasRange ? undefined : edgeCache()
  const cacheKey = cache ? cacheRequestOf(url, width, download) : undefined

  if (cache && cacheKey) {
    const cached = await cache.match(cacheKey)
    if (cached) {
      if (etagMatches(ifNoneMatch, cached.headers.get("etag")))
        return notModified(cached.headers.get("etag")!)
      return headOnly
        ? new Response(null, { status: cached.status, headers: cached.headers })
        : cached
    }
  }

  if (hasRange) {
    const ranged = await storage.get(key, { range: request.headers })
    if (!ranged) return new Response("Not found", { status: 404 })
    const headers = baseHeaders(ranged.httpEtag, download)
    ranged.writeHttpMetadata(headers)
    headers.set("accept-ranges", "bytes")
    if (ranged.range && ranged.size > 0) {
      const { offset, length } = rangeBounds(ranged.range, ranged.size)
      if (length <= 0 || offset >= ranged.size) {
        return new Response("Range Not Satisfiable", {
          status: 416,
          headers: { "content-range": `bytes */${ranged.size}` },
        })
      }
      headers.set("content-range", `bytes ${offset}-${offset + length - 1}/${ranged.size}`)
      headers.set("content-length", String(length))
      return new Response(ranged.body, { status: 206, headers })
    }
    headers.set("content-length", String(ranged.size))
    return new Response(ranged.body, { status: 200, headers })
  }

  const object = await storage.get(key)
  if (!object) return new Response("Not found", { status: 404 })

  const contentType = object.httpMetadata?.contentType ?? "application/octet-stream"
  if (width !== null && TRANSFORMABLE.has(contentType)) {
    const thumbEtag = `"${object.etag}-w${width}"`
    if (etagMatches(ifNoneMatch, thumbEtag)) {
      void object.body.cancel()
      return notModified(thumbEtag)
    }
    try {
      const transformed = await env.IMAGES.input(object.body)
        .transform({ width, height: width, fit: "scale-down" })
        .output({ format: "image/webp", quality: 80 })
      const headers = baseHeaders(thumbEtag, download)
      headers.set("content-type", transformed.contentType())
      const response = new Response(transformed.image(), { status: 200, headers })
      if (cache && cacheKey) runInBackground(cache.put(cacheKey, response.clone()))
      return headOnly ? new Response(null, { status: 200, headers }) : response
    } catch {
      const fallback = await storage.get(key)
      if (!fallback) return new Response("Not found", { status: 404 })
      const headers = baseHeaders(fallback.httpEtag, download)
      fallback.writeHttpMetadata(headers)
      headers.set("accept-ranges", "bytes")
      headers.set("content-length", String(fallback.size))
      return headOnly
        ? new Response(null, { status: 200, headers })
        : new Response(fallback.body, { status: 200, headers })
    }
  }

  if (etagMatches(ifNoneMatch, object.httpEtag)) {
    void object.body.cancel()
    return notModified(object.httpEtag)
  }

  const headers = baseHeaders(object.httpEtag, download)
  object.writeHttpMetadata(headers)
  headers.set("accept-ranges", "bytes")
  headers.set("content-length", String(object.size))
  const response = new Response(object.body, { status: 200, headers })
  if (cache && cacheKey) runInBackground(cache.put(cacheKey, response.clone()))
  return headOnly ? new Response(null, { status: 200, headers }) : response
}

export const Route = createFileRoute("/f/$file")({
  server: {
    handlers: {
      GET: ({ request, params }) => handleGet(request, params.file, false),
      HEAD: ({ request, params }) => handleGet(request, params.file, true),
    },
  },
})
