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
const draft = { role: "continue", url: "https://r/d.mp4", mime: "video/mp4" } as const

describe("Kling 4.5 Preview through Tu-zi", () => {
  const kling = model("Kling 4.5 Preview")
  const final = model("Kling 4.5 Preview Final")

  it("asks for a draft at 480p, with both frames", () => {
    expect(callFor(kling, { prompt: "a cat", references: [first, last] })).toEqual({
      method: "POST",
      path: "/v1/videos",
      body: {
        kind: "json",
        value: {
          model: "kling-4.5-preview",
          prompt: "a cat",
          first_frame: "https://r/f.png",
          last_frame: "https://r/l.png",
          ratio: "16:9",
          duration: 5,
          resolution: "480p",
          draft: true,
        },
      },
    })
  })

  it("asks for a finished video at 1080p", () => {
    const params = { resolution: "1080p", duration: 45, aspectRatio: "9:16" } as const
    expect(callFor(kling, { prompt: "a cat", params }).body).toEqual({
      kind: "json",
      value: {
        model: "kling-4.5-preview",
        prompt: "a cat",
        ratio: "9:16",
        duration: 45,
        resolution: "1080p",
      },
    })
  })

  it("finishes a draft from its provider task alone", () => {
    expect(callFor(final, { prompt: "", references: [draft] }, "task_d").body).toEqual({
      kind: "json",
      value: { model: "kling-4.5-preview", draft_task_id: "task_d", resolution: "1080p" },
    })
    expect(issuesOf(final, { prompt: "" })).toEqual([
      { path: "references", message: "Kling 4.5 Preview Final needs a video to work on" },
    ])
  })

  it("keeps a draft's provider task so it can be finished, and not a finished video's", () => {
    const api = apiOf(kling)
    const task = {
      id: "task_1",
      status: "completed",
      video_url: "https://cdn.example/k.mp4",
      seconds: "4",
    }
    const asset = { kind: "url", url: "https://cdn.example/k.mp4" }
    expect(api.poll?.read({ ...task, metadata: { draft: true } })).toEqual({
      state: "done",
      result: { type: "video", results: [{ asset, session: "task_1" }], usage: { seconds: 4 } },
    })
    expect(api.poll?.read({ ...task, metadata: {} })).toEqual({
      state: "done",
      result: { type: "video", results: [{ asset }], usage: { seconds: 4 } },
    })
  })

  it("follows a task through Tu-zi's states", () => {
    const api = apiOf(kling)
    const pending = { state: "pending", taskId: "task_1" }
    expect(api.read({ id: "task_1", task_id: "task_1", status: "queued" })).toEqual(pending)
    expect(api.poll?.call("task_1")).toEqual({ method: "GET", path: "/v1/videos/task_1" })
    expect(api.poll?.read({ id: "task_1", status: "in_progress", progress: 22 })).toEqual(pending)
    expect(
      api.poll?.read({ id: "task_1", status: "failed", error: { message: "blocked" } })
    ).toEqual({ state: "failed", reason: "blocked" })
  })
})
