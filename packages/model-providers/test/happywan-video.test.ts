import { describe, expect, it } from "vite-plus/test"

import { apiOf, type GenerationInput, type Model, models, resolveInput } from "../src/index.ts"

const model = (name: string) => {
  const found = models.find((entry) => entry.name === name)
  if (!found) throw new Error(`No media model ${name}`)
  return found
}

const callFor = (target: Model, input: GenerationInput, continuation?: string) => {
  const checked = resolveInput(target, input)
  if (!checked.ok) throw new Error(JSON.stringify(checked.issues))
  return apiOf(target).submit(target, { ...checked.value, continuation })
}

const issuesOf = (target: Model, input: GenerationInput) => {
  const checked = resolveInput(target, input)
  return checked.ok ? [] : checked.issues
}

const first = { role: "first-frame", url: "https://r/f.png", mime: "image/png" } as const
const last = { role: "last-frame", url: "https://r/l.png", mime: "image/png" } as const
const guide = { role: "reference", url: "https://r/g.png", mime: "image/png" } as const
const clip = { role: "reference", url: "https://r/c.mp4", mime: "video/mp4" } as const
const voice = { role: "reference", url: "https://r/v.mp3", mime: "audio/mpeg" } as const

describe("HappyWan through Tu-zi", () => {
  const wan = model("HappyWan")
  const output = {
    resolution: "720P",
    ratio: "adaptive",
    audio: true,
    watermark: false,
    return_last_frame: false,
    output_format: "mp4",
  }
  const bodyOf = (name: string, input: GenerationInput) => callFor(model(name), input).body

  it("sends a last frame alone as an image-to-video task", () => {
    expect(callFor(wan, { prompt: "a cat", references: [last] })).toEqual({
      method: "POST",
      path: "/v1/videos",
      body: {
        kind: "json",
        value: {
          model: "happywan",
          input: { prompt: "a cat", media: [{ type: "last_frame", url: "https://r/l.png" }] },
          parameters: { ...output, reference_task_type: "auto", duration: 5 },
        },
      },
    })
  })

  it("sends image, video and audio references in the order given", () => {
    expect(bodyOf("HappyWan", { prompt: "a cat", references: [guide, clip, voice] })).toEqual({
      kind: "json",
      value: {
        model: "happywan",
        input: {
          prompt: "a cat",
          media: [
            { type: "reference_image", url: "https://r/g.png" },
            { type: "reference_video", url: "https://r/c.mp4" },
            { type: "reference_audio", url: "https://r/v.mp3" },
          ],
        },
        parameters: { ...output, reference_task_type: "reference", duration: 5 },
      },
    })
  })

  it("leaves an edit's length to the source and an extension's to the caller", () => {
    const input = { prompt: "make it night", references: [clip] }
    expect(bodyOf("HappyWan Edit", input)).toMatchObject({
      value: { parameters: { reference_task_type: "edit", ratio: "adaptive", duration: -1 } },
    })
    expect(bodyOf("HappyWan Extend", { ...input, params: { duration: 8 } })).toMatchObject({
      value: { parameters: { reference_task_type: "extend", ratio: "adaptive", duration: 8 } },
    })
  })

  it("refuses the combinations Alibaba refuses", () => {
    expect(issuesOf(wan, { prompt: "a cat", references: [first, guide] })).toEqual([
      { path: "references", message: "HappyWan takes frames or references, not both" },
    ])
    expect(issuesOf(wan, { prompt: "a cat", references: [first, first] })).toEqual([
      { path: "references", message: "takes at most one first-frame reference" },
    ])
    expect(issuesOf(model("HappyWan Edit"), { prompt: "a cat", references: [guide] })).toEqual([
      { path: "references", message: "HappyWan Edit needs a video to work on" },
    ])
    expect(
      issuesOf(model("HappyWan Extend"), { prompt: "a cat", references: [clip, guide] })
    ).toEqual([
      {
        path: "references.1",
        message: "HappyWan Extend does not support reference-to-video or video-edit",
      },
    ])
  })

  it("delivers the last frame as a second output", () => {
    expect(
      apiOf(wan).poll?.read({
        id: "task_1",
        status: "completed",
        video_url: "https://cdn.example/w.mp4",
        seconds: "2",
        metadata: { last_frame_url: "https://cdn.example/w.jpg" },
      })
    ).toEqual({
      state: "done",
      result: {
        type: "video",
        results: [
          { asset: { kind: "url", url: "https://cdn.example/w.mp4" } },
          { asset: { kind: "url", url: "https://cdn.example/w.jpg" } },
        ],
        usage: { seconds: 2 },
      },
    })
  })
})
