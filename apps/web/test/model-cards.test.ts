import { modelOf, models, resolveInput } from "@workspace/model-providers"
import { describe, expect, test } from "vite-plus/test"

import { cardsOf, specOf, toJson } from "../src/server/model-cards"

describe("model cards", () => {
  test("describe a model's inputs, runs and price from the catalog", () => {
    expect(specOf(modelOf("doubao-seedream-5-5-261028")!)).toEqual({
      id: "doubao-seedream-5-5-261028",
      name: "Seedream 5.5",
      modality: "image",
      capabilities: ["text-to-image", "image-edit", "multi-reference"],
      runUsd: 0.23 / 7.2,
      prompt: "required",
      params: {
        type: "object",
        properties: {
          aspectRatio: {
            enum: ["1:1", "4:3", "3:4", "3:2", "2:3", "5:4", "4:5", "16:9", "9:16", "21:9"],
            default: "16:9",
          },
          resolution: { enum: ["1K", "1.5K", "2K"], default: "2K" },
          transparent: { type: "boolean", default: false },
        },
        additionalProperties: false,
      },
      references: { max: 10, roles: ["reference"], media: ["image"] },
      maxRuns: 4,
      price:
        "0.13 CNY at 1K, 0.13 CNY at 1.5K, 0.23 CNY at 2K per output; plus 0.05 CNY per reference image",
    })
  })

  test.each(models.map((model) => [model.id, model] as const))(
    "%s accepts every param its card advertises, at the advertised default",
    (_, model) => {
      const { properties } = specOf(model).params
      const params = Object.fromEntries(
        Object.entries(properties).map(([key, property]) => [key, property.default])
      )
      const checked = resolveInput(model, { prompt: "x", params })
      const paramIssues = checked.ok
        ? []
        : checked.issues.filter((issue) => issue.path.startsWith("params"))
      expect(paramIssues).toEqual([])
    }
  )

  const MIME = {
    image: "image/png",
    video: "video/mp4",
    audio: "audio/mpeg",
    document: "application/pdf",
  } as const

  test.each(models.map((model) => [model.id, model] as const))(
    "%s takes the references its card advertises, and needs one exactly when it says so",
    (_, model) => {
      const references = specOf(model).references
      const issuesOf = (input: Parameters<typeof resolveInput>[1]) => {
        const checked = resolveInput(model, input)
        return checked.ok ? [] : checked.issues.filter((issue) => issue.path === "references")
      }
      const prompt = specOf(model).prompt === "none" ? "" : "x"
      if (references === "none") return
      expect(issuesOf({ prompt }).length > 0).toBe(references.required !== undefined)
      for (const media of references.media) {
        const referenceOf = (kind: keyof typeof MIME) => ({
          role: references.roles[0]!,
          url: `https://r/x.${kind}`,
          mime: MIME[kind],
        })
        const source = references.required === "video" && media !== "video"
        const checked = resolveInput(model, {
          prompt,
          references: [...(source ? [referenceOf("video")] : []), referenceOf(media)],
        })
        const mediaIssues = checked.ok
          ? []
          : checked.issues.filter((issue) => issue.path.startsWith("references"))
        expect(mediaIssues).toEqual([])
      }
    }
  )

  test("keep a microdollar cost visible while rounding the rest", () => {
    expect(toJson({ costUsd: 0.000048, p: 0.98765, quoteUsd: 12.345678, zero: 0 })).toBe(
      '{"costUsd":0.000048,"p":0.9877,"quoteUsd":12.3457,"zero":0}'
    )
  })

  test("print a shared prompt guide once per call", () => {
    const cards = cardsOf([
      modelOf("doubao-seedance-2-5-260628")!,
      modelOf("doubao-seedance-2-5-flash-261115")!,
    ])
    expect(cards[0]).toContain("# Seedance 2.5 prompt guide")
    expect(cards[1]).not.toContain("# Seedance 2.5 prompt guide")
    expect(cards[1]).toContain("Prompt guide: the same as Seedance 2.5 above.")
  })

  test("advertises Lyria 4 format, audio-only references, continue role and guide", () => {
    const lyria = modelOf("lyria-4")!
    expect(specOf(lyria)).toEqual({
      id: "lyria-4",
      name: "Lyria 4",
      modality: "audio",
      capabilities: ["text-to-audio", "reference-to-audio", "multi-turn"],
      runUsd: 0.1,
      prompt: "required",
      params: {
        type: "object",
        properties: { format: { enum: ["mp3", "wav"], default: "mp3" } },
        additionalProperties: false,
      },
      references: { max: 2, roles: ["reference", "continue"], media: ["audio"] },
      maxRuns: 4,
      price: "0.1 USD per run",
    })
    expect(cardsOf([lyria])[0]).toContain("# Lyria 4 prompt guide")
  })
})
