import { z } from "zod"

import type { Outcome, Output, Usage } from "../../lib/result"
import { type Adapter, type HttpCall, json, unreadable } from "../api"

const created = z.object({ id: z.string() })

const queried = z.object({
  id: z.string(),
  status: z.string(),
  video_url: z.string().nullish(),
  seconds: z.coerce.number().positive().optional().catch(undefined),
  metadata: z.unknown().optional(),
  error: z.object({ message: z.string().optional() }).nullish(),
})

export type TuziVideo = z.infer<typeof queried>

export const createVideo = (body: Record<string, unknown>): HttpCall => ({
  method: "POST",
  path: "/v1/videos",
  body: json(body),
})

export const tuziVideos = (
  delivered: (task: TuziVideo, url: string) => { results: Output[]; usage?: Usage }
): Pick<Adapter, "read" | "poll"> => ({
  read(body) {
    const parsed = created.safeParse(body)
    return parsed.success
      ? { state: "pending", taskId: parsed.data.id }
      : unreadable("Tu-zi video", parsed.error)
  },
  poll: {
    call: (taskId) => ({ method: "GET", path: `/v1/videos/${taskId}` }),
    read(body): Outcome {
      const parsed = queried.safeParse(body)
      if (!parsed.success) return unreadable("Tu-zi video", parsed.error)
      const { id, status, video_url: url, error } = parsed.data
      if (status === "failed") return { state: "failed", reason: error?.message ?? "Task failed" }
      if (status !== "completed") return { state: "pending", taskId: id }
      if (!url) return { state: "failed", reason: "Finished without a video" }
      return { state: "done", result: { type: "video", ...delivered(parsed.data, url) } }
    },
  },
})
