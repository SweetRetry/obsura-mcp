import { z } from "zod"

import { answersSchema } from "../lib/decision"
import { mediaOf } from "../lib/input"
import { apiModelOf } from "../lib/model"
import { type Adapter, json, unreadable } from "./api"

const response = z.object({
  answers: answersSchema,
  usage: z.object({ total_input_tokens: z.number() }).optional(),
})

export const geminiDecision: Adapter = {
  submit(model, { prompt, references, params, questions }) {
    const resolution = params.mediaResolution === "auto" ? undefined : params.mediaResolution
    const input = [
      ...(prompt ? [{ type: "text", text: prompt }] : []),
      ...references.map((reference) => {
        const media = mediaOf(reference)
        return {
          type: media,
          uri: reference.url,
          mime_type: reference.mime,
          ...(resolution && media !== "audio" && { resolution }),
        }
      }),
    ]
    return {
      method: "POST",
      path: "/v1beta/decisions",
      body: json({ model: apiModelOf(model), input, questions }),
    }
  },
  read(body) {
    const parsed = response.safeParse(body)
    if (!parsed.success) return unreadable("Gemini decision", parsed.error)
    const tokens = parsed.data.usage?.total_input_tokens
    return {
      state: "done",
      result: {
        type: "decision",
        answers: parsed.data.answers,
        ...(tokens !== undefined && { usage: { tokens } }),
      },
    }
  },
}
