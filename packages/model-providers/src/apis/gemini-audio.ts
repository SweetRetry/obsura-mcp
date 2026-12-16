import { z } from "zod"

import { apiModelOf } from "../lib/model"
import { type Outcome, storedFile } from "../lib/result"
import { type Adapter, json, unreadable } from "./api"

const contentItem = z.object({
  type: z.string(),
  text: z.string().optional(),
  data: storedFile.optional(),
})

const step = z.object({
  type: z.string(),
  content: z.array(contentItem).optional(),
})

const interactionError = z.object({
  message: z.string().optional(),
  code: z.string().optional(),
})

const interaction = z.object({
  id: z.string(),
  status: z.string(),
  steps: z.array(step).optional(),
  errors: z.array(interactionError).optional(),
})

function readInteraction(body: unknown): Outcome {
  const parsed = interaction.safeParse(body)
  if (!parsed.success) return unreadable("Gemini interaction", parsed.error)
  const { id, status, steps = [], errors = [] } = parsed.data
  if (status === "failed" || status === "cancelled" || status === "incomplete") {
    const reason =
      errors
        .map((error) => error.message || error.code)
        .filter(Boolean)
        .join("; ") || `Interaction ${status}`
    return { state: "failed", reason }
  }
  if (status !== "completed") return { state: "pending", taskId: id }
  const items = steps.flatMap((entry) =>
    entry.type === "model_output" ? (entry.content ?? []) : []
  )
  const texts = items.flatMap((item) =>
    item.type === "text" && item.text?.trim() ? [item.text.trim()] : []
  )
  const text = texts.length ? texts.join("\n\n") : undefined
  const files = items.flatMap((item) => (item.type === "audio" && item.data ? [item.data] : []))
  if (!files.length) return { state: "failed", reason: "Finished without audio" }
  return {
    state: "done",
    result: {
      type: "audio",
      results: files.map((file) => ({
        asset: { kind: "stored", file },
        ...(text && { text }),
        session: id,
      })),
    },
  }
}

export const geminiAudio: Adapter = {
  base64Paths: [["steps", "content", "data"]],
  submit(model, { prompt, references, params, continuation }) {
    const audioReferences = references.filter((reference) => reference.role === "reference")
    const input = audioReferences.length
      ? [
          { type: "text", text: prompt },
          ...audioReferences.map((reference) => ({
            type: "audio",
            uri: reference.url,
            mime_type: reference.mime,
          })),
        ]
      : prompt
    return {
      method: "POST",
      path: "/v1beta/interactions",
      body: json({
        model: apiModelOf(model),
        input,
        background: true,
        store: true,
        ...(continuation && { previous_interaction_id: continuation }),
        ...(params.format === "wav" && {
          response_format: { type: "audio", mime_type: "audio/wav" },
        }),
      }),
    }
  },
  read: readInteraction,
  poll: {
    call: (taskId) => ({
      method: "GET",
      path: `/v1beta/interactions/${encodeURIComponent(taskId)}`,
    }),
    read: readInteraction,
  },
}
