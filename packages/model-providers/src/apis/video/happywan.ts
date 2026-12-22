import { z } from "zod"

import { mediaOf, type Reference } from "../../lib/input"
import { apiModelOf, type Model } from "../../lib/model"
import type { Adapter } from "../api"
import { createVideo, tuziVideos } from "./tuzi"

const mediaType = (reference: Reference) =>
  reference.role === "first-frame"
    ? "first_frame"
    : reference.role === "last-frame"
      ? "last_frame"
      : `reference_${mediaOf(reference)}`

const taskType = (model: Model, references: readonly Reference[]) =>
  model.mode ?? (references.some(({ role }) => role === "reference") ? "reference" : "auto")

const extras = z.object({ last_frame_url: z.string().optional() }).catch({})

export const happywanVideo: Adapter = {
  submit(model, { prompt, references, params }) {
    return createVideo({
      model: apiModelOf(model),
      input: {
        prompt,
        ...(references.length && {
          media: references.map((reference) => ({
            type: mediaType(reference),
            url: reference.url,
          })),
        }),
      },
      parameters: {
        reference_task_type: taskType(model, references),
        resolution: params.resolution?.toUpperCase(),
        ratio: params.aspectRatio ?? "adaptive",
        duration: params.duration ?? -1,
        audio: params.audio,
        watermark: params.watermark,
        return_last_frame: params.lastFrame,
        output_format: params.format,
      },
    })
  },
  ...tuziVideos(({ seconds, metadata }, url) => {
    const { last_frame_url: lastFrame } = extras.parse(metadata)
    return {
      results: [
        { asset: { kind: "url", url } },
        ...(lastFrame ? [{ asset: { kind: "url" as const, url: lastFrame } }] : []),
      ],
      ...(seconds && { usage: { seconds } }),
    }
  }),
}
