import { z } from "zod"
import { apiModelOf } from "../lib/model"

import type { Outcome } from "../lib/result"
import { type Adapter, json, unreadable } from "./api"

const task = z.object({
  id: z.string(),
  status: z.string(),
  video_url: z.string().optional(),
  error: z.object({ message: z.string() }).nullish(),
})

function outcomeOf(body: unknown): Outcome {
  const parsed = task.safeParse(body)
  if (!parsed.success) return unreadable("image task", parsed.error)
  const { id, status, video_url: url, error } = parsed.data
  switch (status) {
    case "queued":
    case "in_progress":
      return { state: "pending", taskId: id }
    case "completed":
      return url
        ? { state: "done", result: { type: "image", results: [{ asset: { kind: "url", url } }] } }
        : { state: "failed", reason: "Finished without an image" }
    case "failed":
      return { state: "failed", reason: error?.message ?? "Task failed" }
    default:
      return { state: "failed", reason: `Unknown task status ${status}` }
  }
}

export const imageTask: Adapter = {
  submit(model, { prompt, references, params }) {
    const size = params.aspectRatio === "adaptive" ? undefined : params.aspectRatio
    return {
      method: "POST",
      path: "/v1/videos",
      body: json({
        model: apiModelOf(model),
        prompt,
        n: 1,
        response_format: "url",
        ...(size && { size }),
        ...(params.resolution && { resolution: params.resolution }),
        ...(references.length > 0 && { images: references.map((reference) => reference.url) }),
      }),
    }
  },
  read: outcomeOf,
  poll: {
    call: (taskId) => ({ method: "GET", path: `/v1/videos/${taskId}` }),
    read: outcomeOf,
  },
}
