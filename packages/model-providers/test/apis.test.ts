import { describe, expect, it } from "vite-plus/test"

import {
  apiOf,
  costOf,
  type GenerationInput,
  maxRunsOf,
  type Model,
  models,
  quoteOf,
  resolveInput,
} from "../src/index.ts"

const model = (name: string) => {
  const found = models.find((entry) => entry.name === name)
  if (!found) throw new Error(`No media model ${name}`)
  return found
}

const callFor = (target: Model, input: GenerationInput) => {
  const checked = resolveInput(target, input)
  if (!checked.ok) throw new Error(JSON.stringify(checked.issues))
  return apiOf(target).submit(target, checked.value)
}

const issuesOf = (target: Model, input: GenerationInput) => {
  const checked = resolveInput(target, input)
  return checked.ok ? [] : checked.issues
}

describe("input", () => {
  it("fills every control the caller leaves out with the model's default", () => {
    expect(resolveInput(model("Seedream 5.5"), { prompt: "  a cat  " })).toEqual({
      ok: true,
      value: {
        prompt: "a cat",
        references: [],
        params: { aspectRatio: "16:9", resolution: "2K", transparent: false },
      },
    })
  })

  it("refuses a control the model does not have and a value it does not offer", () => {
    expect(
      issuesOf(model("GPT Image 2"), {
        prompt: "a cat",
        params: { duration: 5, quality: "max" },
      })
    ).toEqual([
      { path: "params.duration", message: "GPT Image 2 has no duration control" },
      { path: "params.quality", message: "must be one of low, medium, high" },
    ])
    expect(issuesOf(model("Seedance 2.0"), { prompt: "a cat", params: { duration: 20 } })).toEqual([
      { path: "params.duration", message: "must be between 4 and 15" },
    ])
  })

  it("refuses references the model cannot use", () => {
    const mask = { role: "mask", url: "https://r/m.png", mime: "image/png" } as const
    expect(issuesOf(model("Seedream 5.5"), { prompt: "a cat", references: [mask] })).toEqual([
      { path: "references.0", message: "Seedream 5.5 does not support mask-edit" },
    ])
    const last = { role: "last-frame", url: "https://r/l.png", mime: "image/png" } as const
    expect(issuesOf(model("Seedance 2.0"), { prompt: "a cat", references: [last] })).toEqual([
      { path: "references", message: "a last frame needs a first frame" },
    ])
    const clip = { role: "reference", url: "https://r/c.mp4", mime: "video/mp4" } as const
    const first = { role: "first-frame", url: "https://r/f.png", mime: "image/png" } as const
    expect(issuesOf(model("MiniMax-H3"), { prompt: "a cat", references: [first, clip] })).toEqual([
      { path: "references", message: "MiniMax-H3 takes frames or references, not both" },
    ])
    expect(issuesOf(model("Seedance 2.0"), { prompt: "a cat", references: [first, clip] })).toEqual(
      []
    )
    expect(issuesOf(model("Midjourney V9"), { prompt: "a cat", references: [clip] })).toEqual([
      { path: "references.0", message: "Midjourney V9 does not support video-to-image" },
    ])
    const guides = ["a", "b"].map((name) => ({
      role: "reference" as const,
      url: `https://r/${name}.png`,
      mime: "image/png",
    }))
    expect(issuesOf(model("Seedream 5.5"), { prompt: "a cat", references: guides })).toEqual([])
  })
})

describe("one product input, each provider's spelling", () => {
  const wide = { prompt: "a cat", params: { aspectRatio: "16:9" } } as const

  it("sends Seedream a resolution's pixels at the ratio", () => {
    expect(
      callFor(model("Seedream 5.5"), {
        prompt: "a cat",
        params: { aspectRatio: "16:9", resolution: "2K" },
      })
    ).toEqual({
      method: "POST",
      path: "/images/generations",
      body: {
        kind: "json",
        value: {
          model: "doubao-seedream-5-5-261028",
          prompt: "a cat",
          size: "2736x1536",
          watermark: false,
          response_format: "url",
        },
      },
    })
  })

  it("sends Seedance the ratio it defaults to, adaptive, which follows a first frame's shape", () => {
    const frame = { role: "first-frame", url: "https://r/f.png", mime: "image/png" } as const
    expect(callFor(model("Seedance 2.0 Fast"), { prompt: "a cat", references: [frame] })).toEqual({
      method: "POST",
      path: "/contents/generations/tasks",
      body: {
        kind: "json",
        value: {
          model: "doubao-seedance-2-0-fast-260128",
          content: [
            { type: "text", text: "a cat" },
            { type: "image_url", image_url: { url: "https://r/f.png" }, role: "first_frame" },
          ],
          ratio: "adaptive",
          resolution: "720p",
          duration: 5,
          seed: -1,
          generate_audio: true,
          watermark: false,
        },
      },
    })
  })

  it("sends Nano Banana 3 its ratio, tier and references as Gemini parts", () => {
    const guide = { role: "reference", url: "https://r/g.png", mime: "image/png" } as const
    const input = { prompt: "a cat", params: { aspectRatio: "4:1", resolution: "2K" } } as const
    expect(callFor(model("Nano Banana 3"), { ...input, references: [guide] })).toEqual({
      method: "POST",
      path: "/v1beta/models/gemini-nano-banana-3:generateContent",
      body: {
        kind: "json",
        value: {
          contents: [
            {
              parts: [
                { text: "a cat" },
                { fileData: { mimeType: "image/png", fileUri: "https://r/g.png" } },
              ],
            },
          ],
          generationConfig: {
            responseModalities: ["IMAGE"],
            imageConfig: { aspectRatio: "4:1", imageSize: "2K" },
            thinkingConfig: { thinkingLevel: "MEDIUM" },
          },
        },
      },
    })
  })

  it("leaves Nano Banana 3's ratio to the model when adaptive, but always names the tier", () => {
    const body = callFor(model("Nano Banana 3"), { prompt: "a cat" }).body as {
      value: { generationConfig: { imageConfig: unknown } }
    }
    expect(body.value.generationConfig.imageConfig).toEqual({ imageSize: "1K" })
  })

  it("sends an upscale its one image and no prompt, and refuses a prompt", () => {
    const upscale = model("Nano Banana 3 Upscale")
    const source = { role: "reference", url: "https://r/s.png", mime: "image/png" } as const
    expect(
      callFor(upscale, { prompt: "", references: [source], params: { resolution: "4K" } })
    ).toEqual({
      method: "POST",
      path: "/v1beta/models/gemini-nano-banana-3:generateContent",
      body: {
        kind: "json",
        value: {
          contents: [
            { parts: [{ fileData: { mimeType: "image/png", fileUri: "https://r/s.png" } }] },
          ],
          generationConfig: {
            responseModalities: ["IMAGE"],
            imageConfig: { task: "UPSCALE", imageSize: "4K" },
          },
        },
      },
    })
    expect(issuesOf(upscale, { prompt: "sharper", references: [source] })).toEqual([
      { path: "prompt", message: "Nano Banana 3 Upscale takes no prompt" },
    ])
    expect(issuesOf(upscale, { prompt: "" })).toEqual([
      { path: "references", message: "Nano Banana 3 Upscale needs a reference to work on" },
    ])
    expect(maxRunsOf(upscale)).toBe(1)
  })

  it("sends Midjourney the user's own flags and the model's version", () => {
    const guide = { role: "reference", url: "https://r/g.png", mime: "image/png" } as const
    expect(
      callFor(model("Midjourney V9"), { prompt: "a cat --ar 16:9", references: [guide] })
    ).toEqual({
      method: "POST",
      path: "/mj/submit/imagine",
      body: { kind: "json", value: { prompt: "https://r/g.png a cat --ar 16:9 --v 9" } },
    })
    expect(callFor(model("Niji 8"), { prompt: "an anime cat --video" })).toMatchObject({
      body: { value: { prompt: "an anime cat --video --niji 8" } },
    })
  })

  it("refuses a Midjourney version in the prompt and product controls", () => {
    const refusal = {
      path: "prompt",
      message:
        "Niji 8 sets its own version, so drop --v, --version and --niji or pick another Midjourney model",
    }
    expect(issuesOf(model("Niji 8"), { prompt: "a cat --v 9" })).toEqual([refusal])
    expect(issuesOf(model("Niji 8"), { prompt: "a cat --niji 7" })).toEqual([refusal])
    expect(issuesOf(model("Midjourney V9"), wide)).toEqual([
      { path: "params.aspectRatio", message: "Midjourney V9 has no aspectRatio control" },
    ])
  })

  it("sends GPT Image any ratio as a size with a 1024 short side", () => {
    const sizes = (["16:9", "9:16", "4:3", "21:9", "1:1"] as const).map(
      (aspectRatio) =>
        (
          callFor(model("GPT Image 2"), { prompt: "a cat", params: { aspectRatio } }).body as {
            value: { size: string }
          }
        ).value.size
    )
    expect(sizes).toEqual(["1824x1024", "1024x1824", "1360x1024", "2384x1024", "1024x1024"])
  })

  it("sends GPT Image 2.6 the complexity the user picks, and refuses it on 2.5", () => {
    expect(
      callFor(model("GPT Image 2.6 Flare"), {
        prompt: "a cat",
        params: { complexity: "low" },
      }).body
    ).toEqual({
      kind: "json",
      value: {
        model: "gpt-image-2.6-flare",
        prompt: "a cat",
        size: "1824x1024",
        quality: "medium",
        complexity: "low",
        output_format: "png",
        n: 1,
      },
    })
    expect(
      issuesOf(model("GPT Image 2.5 Flare"), { prompt: "a cat", params: { complexity: "low" } })
    ).toEqual([
      { path: "params.complexity", message: "GPT Image 2.5 Flare has no complexity control" },
    ])
  })

  it("sends GPT Image a documented size, and an upload once it has references", () => {
    const square = { prompt: "a cat", params: { aspectRatio: "3:2" } } as const
    expect(callFor(model("GPT Image 2"), square).body).toEqual({
      kind: "json",
      value: {
        model: "gpt-image-2",
        prompt: "a cat",
        size: "1536x1024",
        quality: "medium",
        output_format: "png",
        n: 1,
      },
    })
    const references = [
      { role: "reference", url: "https://r/a.png", mime: "image/png" },
      { role: "mask", url: "https://r/m.png", mime: "image/png" },
    ] as const
    expect(callFor(model("GPT Image 2"), { ...square, references })).toEqual({
      method: "POST",
      path: "/v1/images/edits",
      body: {
        kind: "multipart",
        fields: {
          model: "gpt-image-2",
          prompt: "a cat",
          size: "1536x1024",
          quality: "medium",
          output_format: "png",
          n: "1",
        },
        files: [
          { field: "image[]", url: "https://r/a.png" },
          { field: "mask", url: "https://r/m.png" },
        ],
      },
    })
  })
})

describe("every provider's answer, one result shape", () => {
  it("reads Seedream's links and sizes", () => {
    const answer = { data: [{ url: "https://ark/a.png", size: "2048x2048" }] }
    expect(apiOf(model("Seedream 5.5")).read(answer)).toEqual({
      state: "done",
      result: {
        type: "image",
        results: [{ asset: { kind: "url", url: "https://ark/a.png" }, width: 2048, height: 2048 }],
      },
    })
  })

  it("reads GPT Image's bytes once the transport has stored them", () => {
    const file = { id: "f1", mime: "image/jpeg", bytes: 6 }
    expect(apiOf(model("GPT Image 2")).read({ data: [{ b64_json: file }] })).toEqual({
      state: "done",
      result: { type: "image", results: [{ asset: { kind: "stored", file } }] },
    })
    expect(
      apiOf(model("GPT Image 2")).read({
        data: [{ b64_json: "", url: "https://cdn.example/a.png" }],
      })
    ).toEqual({
      state: "done",
      result: {
        type: "image",
        results: [{ asset: { kind: "url", url: "https://cdn.example/a.png" } }],
      },
    })
    expect(apiOf(model("GPT Image 2")).base64Paths).toEqual([["b64_json"]])
  })

  it("marks Nano Banana 3's mask and its base image, and adds search and thinking when asked", () => {
    const photo = { role: "reference", url: "https://r/p.png", mime: "image/png" } as const
    const mask = { role: "mask", url: "https://r/m.png", mime: "image/png" } as const
    const body = callFor(model("Nano Banana 3"), {
      prompt: "a helmet",
      references: [photo, mask],
      params: { quality: "low", webSearch: true },
    }).body as { value: Record<string, unknown> }
    expect(body.value).toEqual({
      contents: [
        {
          parts: [
            { text: "a helmet" },
            {
              fileData: { mimeType: "image/png", fileUri: "https://r/p.png" },
              imageMetadata: { referenceType: "BASE_IMAGE" },
            },
            {
              fileData: { mimeType: "image/png", fileUri: "https://r/m.png" },
              imageMetadata: { referenceType: "MASK" },
            },
          ],
        },
      ],
      tools: [{ googleSearch: {} }],
      generationConfig: {
        responseModalities: ["IMAGE"],
        imageConfig: { imageSize: "1K" },
        thinkingConfig: { thinkingLevel: "MINIMAL" },
      },
    })
  })

  it("takes a video as context for Nano Banana 3 but not for other image models", () => {
    const clip = { role: "reference", url: "https://r/c.mp4", mime: "video/mp4" } as const
    expect(issuesOf(model("Nano Banana 3"), { prompt: "a poster", references: [clip] })).toEqual([])
    expect(issuesOf(model("Seedream 5.5"), { prompt: "a poster", references: [clip] })).toEqual([
      { path: "references.0", message: "Seedream 5.5 does not support video-to-image" },
    ])
  })

  it("sends each Nano Banana 3 mode its task, background or layer instruction", () => {
    const source = { role: "reference", url: "https://r/s.png", mime: "image/png" } as const
    const configOf = (name: string, input: GenerationInput) => {
      const body = callFor(model(name), input).body as {
        value: {
          contents: [{ parts: { text?: string }[] }]
          generationConfig: { imageConfig: unknown }
        }
      }
      return {
        text: body.value.contents[0].parts[0]?.text,
        imageConfig: body.value.generationConfig.imageConfig,
      }
    }
    expect(configOf("Nano Banana 3 Transparent", { prompt: "an apple" })).toEqual({
      text: "an apple",
      imageConfig: { background: "TRANSPARENT", imageSize: "1K" },
    })
    expect(configOf("Nano Banana 3 SVG", { prompt: "a poster" })).toEqual({
      text: "a poster",
      imageConfig: { task: "SVG_LAYERING", imageSize: "1K" },
    })
    expect(
      configOf("Nano Banana 3 Layers", { prompt: "", references: [source], params: { layers: 4 } })
        .text
    ).toMatch(/^Decompose this image into 4 separate full-canvas registered layers/)
    expect(issuesOf(model("Nano Banana 3 SVG"), { prompt: "a poster" })).toEqual([])
    expect(issuesOf(model("Nano Banana 3 Layers"), { prompt: "" })).toEqual([
      { path: "references", message: "Nano Banana 3 Layers needs a reference to work on" },
    ])
  })

  it("reads Gemini's stored parts, skips its drafts, and reports a blocked prompt", () => {
    const api = apiOf(model("Nano Banana 3 Upscale"))
    const file = { id: "f2", mime: "image/png", bytes: 5, width: 2, height: 2 }
    const draft = { inlineData: { data: { id: "f1", mime: "image/png", bytes: 5 } }, thought: true }
    const part = { inlineData: { data: file } }
    expect(api.read({ candidates: [{ content: { parts: [{}, draft, part] } }] })).toEqual({
      state: "done",
      result: { type: "image", results: [{ asset: { kind: "stored", file } }] },
    })
    expect(api.base64Paths).toEqual([["inlineData", "data"]])
    expect(api.read({ promptFeedback: { blockReason: "SAFETY" } })).toEqual({
      state: "failed",
      reason: "SAFETY",
    })
  })

  it("follows a Seedance task from submit to video, with the tokens it billed", () => {
    const api = apiOf(model("Seedance 2.0"))
    expect(api.read({ id: "cgt-1" })).toEqual({ state: "pending", taskId: "cgt-1" })
    expect(api.poll?.call("cgt-1")).toEqual({
      method: "GET",
      path: "/contents/generations/tasks/cgt-1",
    })
    expect(api.poll?.read({ id: "cgt-1", status: "running" })).toEqual({
      state: "pending",
      taskId: "cgt-1",
    })
    const done = {
      id: "cgt-1",
      status: "succeeded",
      content: { video_url: "https://ark/v.mp4" },
      usage: { completion_tokens: 108900 },
    }
    expect(api.poll?.read(done)).toEqual({
      state: "done",
      result: {
        type: "video",
        results: [{ asset: { kind: "url", url: "https://ark/v.mp4" } }],
        usage: { tokens: 108900 },
      },
    })
    const failed = { id: "cgt-1", status: "failed", error: { message: "Sensitive content" } }
    expect(api.poll?.read(failed)).toEqual({ state: "failed", reason: "Sensitive content" })
  })

  it("follows a Midjourney task, its progress and its split images", () => {
    const api = apiOf(model("Midjourney V9"))
    expect(api.read({ code: 1, result: "17" })).toEqual({ state: "pending", taskId: "17" })
    expect(api.read({ code: 24, description: "Banned prompt" })).toEqual({
      state: "failed",
      reason: "Banned prompt",
    })
    expect(api.poll?.read({ id: "17", status: "IN_PROGRESS", progress: "45%" })).toEqual({
      state: "pending",
      taskId: "17",
      progress: 45,
    })
    const done = { id: "17", status: "SUCCESS", imageUrls: [{ url: "https://mj/1.png" }] }
    expect(api.poll?.read(done)).toEqual({
      state: "done",
      result: { type: "image", results: [{ asset: { kind: "url", url: "https://mj/1.png" } }] },
    })
  })

  it("turns an answer it cannot parse into a failure instead of throwing", () => {
    const outcome = apiOf(model("Seedream 5.5")).read({ error: "rate limited" })
    expect(outcome.state).toBe("failed")
  })
})

describe("Seed Audio on Ark", () => {
  const audio = model("Seed Audio 1.5")

  it("sends a voice to copy as reference audio", () => {
    const voice = { role: "reference", url: "https://r/v.mp3", mime: "audio/mpeg" } as const
    expect(callFor(audio, { prompt: "@音频1：“你好。”", references: [voice] })).toEqual({
      method: "POST",
      path: "/contents/generations",
      body: {
        kind: "json",
        value: {
          model: "doubao-seed-audio-1-5-261128",
          content: [
            { type: "text", text: "@音频1：“你好。”" },
            { type: "audio_url", audio_url: { url: "https://r/v.mp3" }, role: "reference_audio" },
          ],
          output_format: "mp3",
          watermark: false,
        },
      },
    })
  })

  it("bills the seconds Ark generated, which can exceed the file's length", () => {
    expect(
      apiOf(audio).read({
        content: { audios: [{ url: "https://r/a.mp3" }] },
        usage: { duration_ms: 24_280, final_duration_ms: 21_845 },
      })
    ).toEqual({
      state: "done",
      result: {
        type: "audio",
        results: [{ asset: { kind: "url", url: "https://r/a.mp3" }, durationMs: 21_845 }],
        usage: { seconds: 24.28 },
      },
    })
  })
})

describe("Suno through Tu-zi", () => {
  const suno = model("Suno v6")
  const input = { prompt: "[Verse] hello", references: [], params: {} }

  it("submits the prompt and the model id as mv", () => {
    expect(apiOf(suno).submit(suno, input)).toEqual({
      method: "POST",
      path: "/suno/submit/music",
      body: { kind: "json", value: { prompt: "[Verse] hello", mv: "chirp-hawk" } },
    })
  })

  it("takes the task id the submit answers with", () => {
    const adapter = apiOf(suno)
    expect(adapter.read({ code: "success", message: "", data: "task_abc" })).toEqual({
      state: "pending",
      taskId: "task_abc",
    })
    expect(adapter.poll?.call("task_abc")).toEqual({
      method: "GET",
      path: "/v1/suno/feed?ids=task_abc",
    })
  })

  it("refuses a submit the envelope marks as failed, with its message", () => {
    expect(apiOf(suno).read({ code: "fail", message: "quota exhausted" })).toEqual({
      state: "failed",
      reason: "quota exhausted",
    })
  })

  it("delivers every song's audio once the task is SUCCESS", () => {
    const poll = apiOf(suno).poll!
    expect(
      poll.read({
        code: "success",
        data: [
          {
            task_id: "task_abc",
            status: "SUCCESS",
            fail_reason: "",
            data: [
              { status: "complete", audio_url: "https://cdn/a.mp3" },
              { status: "complete", audio_url: "https://cdn/b.mp3" },
            ],
          },
        ],
      })
    ).toEqual({
      state: "done",
      result: {
        type: "audio",
        results: [
          { asset: { kind: "url", url: "https://cdn/a.mp3" } },
          { asset: { kind: "url", url: "https://cdn/b.mp3" } },
        ],
      },
    })
  })

  it("fails the task with its fail reason", () => {
    expect(
      apiOf(suno).poll?.read({
        code: "success",
        data: [
          { task_id: "task_abc", status: "FAILURE", fail_reason: "Content blocked", data: [] },
        ],
      })
    ).toEqual({ state: "failed", reason: "Content blocked" })
  })

  it("fails a finished task whose songs carry no audio", () => {
    expect(
      apiOf(suno).poll?.read({
        code: "success",
        data: [{ task_id: "task_abc", status: "SUCCESS", fail_reason: "", data: [{}] }],
      })
    ).toEqual({ state: "failed", reason: "Finished without audio" })
  })
})

describe("Lyria 4 through Google AI Studio", () => {
  const lyria = model("Lyria 4")
  const riff = { role: "reference", url: "https://r/riff.wav", mime: "audio/wav" } as const
  const prev = { role: "continue", url: "https://r/prev.mp3", mime: "audio/mpeg" } as const

  it("submits background interactions, opts into WAV only when asked, and sends instrumental refs", () => {
    expect(callFor(lyria, { prompt: "solo piano" })).toEqual({
      method: "POST",
      path: "/v1beta/interactions",
      body: {
        kind: "json",
        value: {
          model: "lyria-4",
          input: "solo piano",
          background: true,
          store: true,
        },
      },
    })
    expect(
      callFor(lyria, {
        prompt: "build around this riff",
        references: [riff],
        params: { format: "wav" },
      })
    ).toEqual({
      method: "POST",
      path: "/v1beta/interactions",
      body: {
        kind: "json",
        value: {
          model: "lyria-4",
          input: [
            { type: "text", text: "build around this riff" },
            { type: "audio", uri: "https://r/riff.wav", mime_type: "audio/wav" },
          ],
          background: true,
          store: true,
          response_format: { type: "audio", mime_type: "audio/wav" },
        },
      },
    })
  })

  it("chains multi-turn edits via previous_interaction_id without resending the continued clip", () => {
    const checked = resolveInput(lyria, {
      prompt: "add a cello counter-melody",
      references: [prev, riff],
      params: { format: "wav" },
    })
    expect(checked.ok).toBe(true)
    if (!checked.ok) return
    expect(apiOf(lyria).submit(lyria, { ...checked.value, continuation: "v1_prev" })).toEqual({
      method: "POST",
      path: "/v1beta/interactions",
      body: {
        kind: "json",
        value: {
          model: "lyria-4",
          input: [
            { type: "text", text: "add a cello counter-melody" },
            { type: "audio", uri: "https://r/riff.wav", mime_type: "audio/wav" },
          ],
          background: true,
          store: true,
          previous_interaction_id: "v1_prev",
          response_format: { type: "audio", mime_type: "audio/wav" },
        },
      },
    })
  })

  it("restricts external references to audio and allows at most one continue reference", () => {
    const photo = { role: "reference", url: "https://r/p.png", mime: "image/png" } as const
    const clip = { role: "reference", url: "https://r/c.mp4", mime: "video/mp4" } as const
    const wrongContinue = { role: "continue", url: "https://r/p.png", mime: "image/png" } as const
    expect(issuesOf(lyria, { prompt: "song", references: [photo] })).toEqual([
      { path: "references.0", message: "Lyria 4 only takes audio references" },
    ])
    expect(issuesOf(lyria, { prompt: "song", references: [clip] })).toEqual([
      { path: "references.0", message: "Lyria 4 only takes audio references" },
    ])
    expect(issuesOf(lyria, { prompt: "edit", references: [wrongContinue] })).toEqual([
      { path: "references.0", message: "Lyria 4 can only continue audio outputs" },
    ])
    expect(issuesOf(lyria, { prompt: "edit", references: [prev, prev] })).toEqual([
      { path: "references", message: "takes at most one continue reference" },
    ])
    expect(issuesOf(model("Seed Audio 1.5"), { prompt: "edit", references: [prev] })).toEqual([
      {
        path: "references.0",
        message: "Seed Audio 1.5 does not support multi-turn or draft-to-final",
      },
    ])
  })

  it("polls interactions and extracts stored audio, companion song plan and session id", () => {
    const api = apiOf(lyria)
    expect(api.base64Paths).toEqual([["steps", "content", "data"]])
    expect(api.read({ id: "v1_abc", status: "in_progress" })).toEqual({
      state: "pending",
      taskId: "v1_abc",
    })
    expect(api.poll?.call("v1_abc")).toEqual({
      method: "GET",
      path: "/v1beta/interactions/v1_abc",
    })
    const file = { id: "f1", mime: "audio/wav", bytes: 8_669_412, durationMs: 45_153 }
    expect(
      api.poll?.read({
        id: "v1_abc",
        status: "completed",
        steps: [
          { type: "user_input", content: [{ type: "text", text: "solo piano" }] },
          { type: "model_output", content: [{ type: "text", text: "# Serene Sketch\n\n## A" }] },
          { type: "thought", signature: "sig" },
          {
            type: "model_output",
            content: [{ type: "audio", mime_type: "audio/wav", data: file }],
          },
        ],
      })
    ).toEqual({
      state: "done",
      result: {
        type: "audio",
        results: [
          {
            asset: { kind: "stored", file },
            text: "# Serene Sketch\n\n## A",
            session: "v1_abc",
          },
        ],
      },
    })
    expect(
      api.poll?.read({
        id: "v1_abc",
        status: "failed",
        errors: [{ code: "NOT_FOUND", message: "Audio URL not found" }],
      })
    ).toEqual({ state: "failed", reason: "Audio URL not found" })
  })
})

describe("one model, several ways to call it", () => {
  const photo = { role: "reference", url: "https://r/p.png", mime: "image/png" } as const
  const clip = { role: "reference", url: "https://r/c.mp4", mime: "video/mp4" } as const

  it("sends a decomposition to the model it is a mode of, at a size tier, without a prompt", () => {
    expect(
      callFor(model("Seedream 5.5 Layers"), {
        prompt: "",
        references: [photo],
        params: { layers: 12, textRecognition: true },
      })
    ).toEqual({
      method: "POST",
      path: "/images/generations",
      body: {
        kind: "json",
        value: {
          model: "doubao-seedream-5-5-261028",
          size: "2K",
          image: "https://r/p.png",
          layer_decomposition: true,
          layer_decomposition_options: { max_images: 12, text_recognition: true },
          watermark: false,
          response_format: "url",
        },
      },
    })
  })

  it("refuses a mode without the input it works on", () => {
    expect(issuesOf(model("Seedream 5.5 Layers"), { prompt: "" })).toEqual([
      { path: "references", message: "Seedream 5.5 Layers needs a reference to work on" },
    ])
    expect(issuesOf(model("Seedream 5.5"), { prompt: "" })).toEqual([
      { path: "prompt", message: "is empty" },
    ])
    expect(
      issuesOf(model("Seedance 2.5 Edit"), { prompt: "make it night", references: [photo] })
    ).toEqual([{ path: "references", message: "Seedance 2.5 Edit needs a video to work on" }])
  })

  it("sends an edit as Ark's edit task, in the input's shape and length", () => {
    expect(
      callFor(model("Seedance 2.5 Edit"), { prompt: "make it night", references: [clip] })
    ).toEqual({
      method: "POST",
      path: "/contents/generations/tasks",
      body: {
        kind: "json",
        value: {
          model: "doubao-seedance-2-5-260628",
          content: [
            { type: "text", text: "make it night" },
            { type: "video_url", video_url: { url: "https://r/c.mp4" }, role: "reference_video" },
          ],
          omni_reference_task_type: "edit",
          ratio: "adaptive",
          resolution: "720p",
          duration: -1,
          seed: -1,
          generate_audio: true,
          watermark: false,
        },
      },
    })
  })

  it("reads each layer's place on the source and its text", () => {
    const layer = {
      url: "https://ark/l1.png",
      size: "400x120",
      z_index: 2,
      bounding_box: { absolute: [10, 20, 410, 140], normalized: [1, 2, 3, 4] },
      text_recognition: { text: "SALE", lines: [] },
    }
    const base = { url: "https://ark/base.png", size: "2048x2048" }
    expect(apiOf(model("Seedream 5.5 Layers")).read({ data: [base, layer] })).toEqual({
      state: "done",
      result: {
        type: "image",
        results: [
          { asset: { kind: "url", url: "https://ark/base.png" }, width: 2048, height: 2048 },
          {
            asset: { kind: "url", url: "https://ark/l1.png" },
            width: 400,
            height: 120,
            layer: { z: 2, box: [10, 20, 410, 140], text: "SALE" },
          },
        ],
      },
    })
  })

  it("returns the last frame as a second output when asked", () => {
    const done = {
      id: "t1",
      status: "succeeded",
      content: { video_url: "https://ark/v.mp4", last_frame_url: "https://ark/last.jpg" },
      usage: { completion_tokens: 100 },
    }
    expect(apiOf(model("Seedance 2.5")).poll!.read(done)).toEqual({
      state: "done",
      result: {
        type: "video",
        results: [
          { asset: { kind: "url", url: "https://ark/v.mp4" } },
          { asset: { kind: "url", url: "https://ark/last.jpg" } },
        ],
        usage: { tokens: 100 },
      },
    })
  })
})

describe("Gemini Decision 2", () => {
  const decision = model("Gemini Decision 2")
  const image = { role: "reference", url: "https://r/a.png", mime: "image/png" } as const
  const questions = {
    matches: { type: "noul", instructions: "Does it show a cat?" },
    style: { type: "choice", instructions: "Which style?", criteria: { photo: "", drawing: "" } },
  }

  it("sends the prompt and references as content blocks and the questions as given", () => {
    expect(
      callFor(decision, {
        prompt: "Made for: a cat",
        references: [image, { role: "reference", url: "https://r/b.pdf", mime: "application/pdf" }],
        params: { mediaResolution: "low" },
        questions,
      })
    ).toEqual({
      method: "POST",
      path: "/v1beta/decisions",
      body: {
        kind: "json",
        value: {
          model: "gemini-decision-2",
          input: [
            { type: "text", text: "Made for: a cat" },
            { type: "image", uri: "https://r/a.png", mime_type: "image/png", resolution: "low" },
            {
              type: "document",
              uri: "https://r/b.pdf",
              mime_type: "application/pdf",
              resolution: "low",
            },
          ],
          questions,
        },
      },
    })
  })

  it("reads the answers and bills the reported input tokens", () => {
    const answers = { matches: { type: "noul", noul: 0.9, confidence: 0.9 } }
    const outcome = apiOf(decision).read({
      answers,
      usage: { total_input_tokens: 1304, total_output_tokens: 0 },
    })
    expect(outcome).toEqual({
      state: "done",
      result: { type: "decision", answers, usage: { tokens: 1304 } },
    })
    expect(costOf(decision, {}, { runs: 1, outputs: 1, tokens: 1304 })).toBeCloseTo(0.0001304, 10)
    expect(quoteOf(decision, {}, 1).usd).toBeCloseTo(0.0262144, 10)
  })

  it("refuses what the decisions API would reject", () => {
    expect(issuesOf(decision, { prompt: "", questions })).toEqual([
      { path: "prompt", message: "Gemini Decision 2 needs a prompt or a reference to decide on" },
    ])
    expect(issuesOf(decision, { prompt: "x" })).toEqual([
      { path: "questions", message: "Gemini Decision 2 needs questions" },
    ])
    expect(
      issuesOf(decision, {
        prompt: "x",
        references: [{ role: "reference", url: "https://r/a.svg", mime: "image/svg+xml" }],
        questions: { "bad key": { type: "noul", instructions: "?" } },
      })
    ).toEqual([
      { path: "references.0", message: "Gemini Decision 2 cannot read image/svg+xml" },
      { path: "questions.bad key", message: "key must be 1 to 64 of A-Z a-z 0-9 _ -" },
    ])
    expect(
      issuesOf(decision, {
        prompt: "",
        references: [{ role: "reference", url: "https://r/a.mp4", mime: "video/mp4" }],
        params: { mediaResolution: "ultra_high" },
        questions,
      })
    ).toEqual([{ path: "params.mediaResolution", message: "ultra_high is for images only" }])
    expect(issuesOf(model("Seedream 5.5"), { prompt: "a cat", questions })).toEqual([
      { path: "questions", message: "Seedream 5.5 takes no questions" },
    ])
  })
})
