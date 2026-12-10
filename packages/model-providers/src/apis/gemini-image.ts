import { z } from "zod"
import type { Reference } from "../lib/input"
import { apiModelOf, type MediaModel, type Mode } from "../lib/model"
import type { Params, Quality } from "../lib/params"

import { type Adapter, json, unreadable } from "./api"

const response = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({
            parts: z.array(
              z.object({
                inlineData: z.object({ mimeType: z.string(), data: z.string() }).optional(),
                thought: z.boolean().optional(),
              })
            ),
          })
          .optional(),
        finishReason: z.string().optional(),
      })
    )
    .optional(),
  promptFeedback: z.object({ blockReason: z.string() }).optional(),
})

const TASKS: Partial<Record<Mode, string>> = { upscale: "UPSCALE", svg: "SVG_LAYERING" }

const THINKING: Partial<Record<Quality, string>> = {
  low: "MINIMAL",
  medium: "MEDIUM",
  high: "HIGH",
}

const layersPrompt = (layers: number, prompt: string) =>
  [
    `Decompose this image into ${layers} separate full-canvas registered layers, keeping every element at its exact original pixel coordinates and scale. Put the fully inpainted background on the first layer and isolate each remaining element on a transparent background.`,
    prompt,
  ]
    .filter(Boolean)
    .join(" ")

const textOf = (model: MediaModel, prompt: string, params: Partial<Params>) =>
  model.mode === "layers" ? layersPrompt(params.layers ?? 3, prompt) : prompt

function partsOf(references: readonly Reference[]) {
  const masked = references.some((reference) => reference.role === "mask")
  const base = masked ? references.findIndex((reference) => reference.role === "reference") : -1
  return references.map((reference, index) => {
    const fileData = { mimeType: reference.mime, fileUri: reference.url }
    if (reference.role === "mask") return { fileData, imageMetadata: { referenceType: "MASK" } }
    if (index === base) return { fileData, imageMetadata: { referenceType: "BASE_IMAGE" } }
    return { fileData }
  })
}

export const geminiImage: Adapter = {
  submit(model, { prompt, references, params }) {
    const text = textOf(model, prompt, params)
    const task = model.mode && TASKS[model.mode]
    const aspectRatio = params.aspectRatio === "adaptive" ? undefined : params.aspectRatio
    const thinkingLevel = params.quality && THINKING[params.quality]
    return {
      method: "POST",
      path: `/v1beta/models/${apiModelOf(model)}:generateContent`,
      body: json({
        contents: [{ parts: [...(text ? [{ text }] : []), ...partsOf(references)] }],
        ...(params.webSearch && { tools: [{ googleSearch: {} }] }),
        generationConfig: {
          responseModalities: ["IMAGE"],
          imageConfig: {
            ...(task && { task }),
            ...(model.mode === "transparent" && { background: "TRANSPARENT" }),
            ...(aspectRatio && { aspectRatio }),
            ...(params.resolution && { imageSize: params.resolution }),
          },
          ...(thinkingLevel && { thinkingConfig: { thinkingLevel } }),
        },
      }),
    }
  },
  read(body) {
    const parsed = response.safeParse(body)
    if (!parsed.success) return unreadable("Gemini", parsed.error)
    const { candidates = [], promptFeedback } = parsed.data
    const results = candidates.flatMap((candidate) =>
      (candidate.content?.parts ?? []).flatMap(({ inlineData, thought }) =>
        inlineData && !thought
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
    const reason = promptFeedback?.blockReason ?? candidates[0]?.finishReason ?? "No image"
    return { state: "failed", reason }
  },
}
