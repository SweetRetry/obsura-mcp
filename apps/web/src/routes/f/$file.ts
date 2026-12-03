import { createFileRoute } from "@tanstack/react-router"
import { storage } from "void/storage"

import { outputIdOf, outputKey } from "@/server/generation/runs.server"

export const Route = createFileRoute("/f/$file")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const id = outputIdOf(params.file)
        if (!id) return new Response("Not found", { status: 404 })
        const object = await storage.get(outputKey(id))
        if (!object) return new Response("Not found", { status: 404 })
        const headers = new Headers()
        object.writeHttpMetadata(headers)
        headers.set("etag", object.httpEtag)
        headers.set("x-content-type-options", "nosniff")
        headers.set("content-security-policy", "sandbox")
        headers.set("cache-control", "public, max-age=31536000, immutable")
        return new Response(object.body, { headers })
      },
    },
  },
})
