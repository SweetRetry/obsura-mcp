import { z } from "zod"

import { apiModelOf } from "../lib/model"
import { type Adapter, json, unreadable } from "./api"
import { contentOf } from "./content"

/** `duration_ms` is what Ark bills. `final_duration_ms` is the length of the file. */
const answer = z.object({
  content: z.object({ audios: z.array(z.object({ url: z.string() })) }),
  usage: z.object({ duration_ms: z.number(), final_duration_ms: z.number().optional() }).optional(),
})

/**
 * Seed Audio on Ark answers in the same request. It asks for MP3, since six minutes of WAV is 63 MB
 * and a Worker holds each output in memory while it copies it.
 */
export const arkAudio: Adapter = {
  submit(model, { prompt, references, params }) {
    return {
      method: "POST",
      path: "/contents/generations",
      body: json({
        model: apiModelOf(model),
        content: [{ type: "text", text: prompt }, ...references.map(contentOf)],
        output_format: "mp3",
        watermark: params.watermark ?? false,
      }),
    }
  },
  read(body) {
    const parsed = answer.safeParse(body)
    if (!parsed.success) return unreadable("Ark audio", parsed.error)
    const { content, usage } = parsed.data
    return {
      state: "done",
      result: {
        type: "audio",
        results: content.audios.map(({ url }) => ({
          asset: { kind: "url", url },
          durationMs: usage?.final_duration_ms,
        })),
        ...(usage && { usage: { seconds: usage.duration_ms / 1000 } }),
      },
    }
  },
}
