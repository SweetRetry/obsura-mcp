import { z } from "zod"
import { apiModelOf } from "../lib/model"

import { type Adapter, json, unreadable } from "./api"

const chunk = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({
            parts: z.array(
              z.object({
                inlineData: z.object({ mimeType: z.string(), data: z.string() }).optional(),
              })
            ),
          })
          .optional(),
        finishReason: z.string().optional(),
      })
    )
    .optional(),
  promptFeedback: z.object({ blockReason: z.string() }).optional(),
  error: z.object({ message: z.string() }).optional(),
})

export const geminiImage: Adapter = {
  submit(model, { prompt, references, params }) {
    const aspectRatio = params.aspectRatio === "adaptive" ? undefined : params.aspectRatio
    return {
      method: "POST",
      path: `/v1beta/models/${apiModelOf(model)}:streamGenerateContent?alt=sse`,
      answer: "sse",
      body: json({
        contents: [
          {
            role: "user",
            parts: [
              { text: prompt },
              ...references.map((reference) => ({
                fileData: { mimeType: reference.mime, fileUri: reference.url },
              })),
            ],
          },
        ],
        generationConfig: {
          responseModalities: ["IMAGE"],
          imageConfig: {
            ...(aspectRatio && { aspectRatio }),
            ...(params.resolution && { imageSize: params.resolution }),
          },
        },
      }),
    }
  },
  read(body) {
    const parsed = z.array(chunk).safeParse(body)
    if (!parsed.success) return unreadable("Gemini", parsed.error)
    const chunks = parsed.data
    const error = chunks.find((each) => each.error)?.error
    if (error) return { state: "failed", reason: error.message }
    const candidates = chunks.flatMap((each) => each.candidates ?? [])
    const results = candidates.flatMap((candidate) =>
      (candidate.content?.parts ?? []).flatMap(({ inlineData }) =>
        inlineData
          ? [
              {
                asset: {
                  kind: "inline" as const,
                  mime: inlineData.mimeType,
                  base64: inlineData.data,
                },
              },
            ]
          : []
      )
    )
    if (results.length) return { state: "done", result: { type: "image", results } }
    const reason =
      chunks.find((each) => each.promptFeedback)?.promptFeedback?.blockReason ??
      candidates.find((candidate) => candidate.finishReason)?.finishReason ??
      "No image"
    return { state: "failed", reason }
  },
}
