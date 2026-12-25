import { type Model, modelOf } from "@workspace/model-providers"
import { afterEach, describe, expect, test, vi } from "vite-plus/test"

vi.mock("void/storage", () => ({ storage: {} }))
vi.mock("@env", () => ({
  default: { BETTER_AUTH_URL: "http://localhost:5173", TUZI_API_KEY: "test" },
}))
vi.mock("../src/server/log.server", () => ({ log: () => {}, warn: () => {} }))

import { pollRun, submitRun } from "../src/server/generation/provider.server"
import { runOf } from "../src/server/generation/runs.server"

const midjourney = modelOf("midjourney-9") as Model
const input = { prompt: "A lighthouse at dusk", params: {}, references: [] }
const answers = (status: number) =>
  vi.stubGlobal("fetch", async () => new Response(`error code: ${status}`, { status }))

afterEach(() => vi.unstubAllGlobals())

describe("what the audit counts as possibly billed", () => {
  test.each([521, 523, 525, 526])("not a submit that never connected (%i)", async (status) => {
    answers(status)
    expect(await runOf("task", await submitRun(midjourney, input, "task"))).toEqual({
      failed: `Tu-zi could not be reached: error code: ${status}`,
    })
  })

  test.each([500, 503, 522, 524])("a submit that may have arrived (%i)", async (status) => {
    answers(status)
    expect(await runOf("task", await submitRun(midjourney, input, "task"))).toEqual({
      lost: `Tu-zi answered ${status}: error code: ${status}`,
    })
  })

  test("a poll that never connected leaves the outcome unknown", async () => {
    answers(525)
    expect((await pollRun(midjourney, "task", "provider-task")).state).toBe("unknown")
  })
})
