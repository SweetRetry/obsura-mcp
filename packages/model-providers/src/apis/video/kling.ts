import { z } from "zod"

import { apiModelOf } from "../../lib/model"
import type { Adapter } from "../api"
import { createVideo, tuziVideos } from "./tuzi"

const draft = z.object({ draft: z.literal(true) })

export const klingVideo: Adapter = {
  submit(model, { prompt, references, params, continuation }) {
    if (model.mode === "final")
      return createVideo({
        model: apiModelOf(model),
        draft_task_id: continuation,
        resolution: "1080p",
      })
    const frame = (role: "first-frame" | "last-frame") =>
      references.find((reference) => reference.role === role)?.url
    const first = frame("first-frame")
    const last = frame("last-frame")
    return createVideo({
      model: apiModelOf(model),
      prompt,
      ...(first && { first_frame: first }),
      ...(last && { last_frame: last }),
      ratio: params.aspectRatio,
      duration: params.duration,
      resolution: params.resolution,
      ...(params.resolution === "480p" && { draft: true }),
    })
  },
  ...tuziVideos(({ id, seconds, metadata }, url) => ({
    results: [
      {
        asset: { kind: "url", url },
        ...(draft.safeParse(metadata).success && { session: id }),
      },
    ],
    ...(seconds && { usage: { seconds } }),
  })),
}
