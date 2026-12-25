import fc from "fast-check"
import { db, eq } from "void/db"
import { afterAll, beforeAll, describe, expect, test, vi } from "vite-plus/test"

import { generationTask, user } from "../db/schema"
import { deleteUserOutputs } from "../src/server/generation/deletion.server"
import { filesOf } from "../src/server/generation/runs.server"
import type { TaskRow } from "../src/server/generation/tasks.server"
import { advance, startTasks, submitTasks } from "../src/server/generation/tasks.server"

type Answer = "pending" | "unknown" | "failed" | "done"

const provider = vi.hoisted(() => ({ submits: [] as Answer[], polls: new Map<string, Answer[]>() }))

const sentOf = (answer: Answer, providerTask: string) => {
  if (answer === "pending") return { state: "pending", taskId: providerTask }
  if (answer === "unknown") return { state: "unknown", reason: "Provider timed out" }
  if (answer === "failed") return { state: "failed", reason: "Provider refused" }
  return {
    state: "done",
    result: {
      type: "image",
      results: [
        {
          asset: { kind: "stored", file: { id: providerTask, mime: "image/png", bytes: 1 } },
          text: 'Verse "one"\n第二段 \u2028 é',
        },
      ],
    },
  }
}

vi.mock("void/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("void/db")>()),
  db: (await import("./memory-d1")).memoryD1(),
}))
vi.mock("void/storage", () => ({ storage: { delete: async () => {}, head: async () => null } }))
vi.mock("void/queues", () => ({ queues: { generations: { send: async () => {} } } }))
vi.mock("cloudflare:workers", () => ({ waitUntil: () => {} }))
vi.mock("@env", () => ({ default: { BETTER_AUTH_URL: "http://localhost:5173" } }))
vi.mock("../src/server/generation/provider.server", () => ({
  submitRun: async () => {
    const providerTask = `run-${crypto.randomUUID()}`
    provider.polls.set(providerTask, [])
    return sentOf(provider.submits.shift() ?? "pending", providerTask)
  },
  pollRun: async (_model: unknown, _task: string, providerTask: string) =>
    sentOf(provider.polls.get(providerTask)?.shift() ?? "pending", providerTask),
}))
vi.mock("../src/server/log.server", () => ({ log: () => {}, warn: () => {} }))

const MODEL = "doubao-seedream-5-5-261028"
const HOUR = 3_600_000
const OPEN = new Set(["running", "confirming"])
const NEXT: Record<string, string[]> = {
  running: ["running", "confirming", "succeeded", "partial", "failed"],
  confirming: ["confirming", "succeeded", "partial", "failed"],
  succeeded: ["succeeded"],
  partial: ["partial"],
  failed: ["failed"],
}

const answer = fc.constantFrom<Answer>("pending", "unknown", "failed", "done")
const lifecycle = fc.record({
  runs: fc.array(fc.record({ submit: answer, polls: fc.array(answer, { maxLength: 6 }) }), {
    minLength: 1,
    maxLength: 4,
  }),
  waits: fc.array(fc.integer({ min: 60_000, max: 8 * HOUR }), { minLength: 1, maxLength: 12 }),
})

const rowOf = async (id: string) =>
  (await db.select().from(generationTask).where(eq(generationTask.id, id)))[0]!

async function submitted(runs: { submit: Answer; polls: Answer[] }[]): Promise<TaskRow> {
  const [result] = await submitTasks({ userId: "admin", clientId: null }, [
    { model: MODEL, prompt: "A lighthouse at dusk", runs: runs.length },
  ])
  if (!result || !("ok" in result)) throw new Error(`Not submitted: ${JSON.stringify(result)}`)
  provider.submits.push(...runs.map((run) => run.submit))
  const before = new Set(provider.polls.keys())
  await startTasks([result.ok.id])
  const started = [...provider.polls.keys()].filter((key) => !before.has(key))
  started.forEach((key, index) => provider.polls.set(key, [...runs[index]!.polls]))
  return rowOf(result.ok.id)
}

let clock = new Date("2026-12-16T08:00:00Z").getTime()
const wait = (ms: number) => vi.setSystemTime((clock += ms))

describe("task lifecycle", () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(clock)
    await db.insert(user).values({ id: "admin", name: "Admin", email: "admin@example.com" })
  })
  afterAll(() => vi.useRealTimers())

  test("moves only forward, keeps what delivered, and closes within a day of starting", async () => {
    await fc.assert(
      fc.asyncProperty(lifecycle, async ({ runs, waits }) => {
        let task = await submitted(runs)
        const startedAt = clock
        const delivered = new Map<number, string>()
        for (const ms of [...waits, 25 * HOUR, 25 * HOUR]) {
          wait(ms)
          const [next] = await advance([task], "cron")
          expect(NEXT[task.state]).toContain(next!.state)
          if (!OPEN.has(task.state)) expect(next).toEqual(task)
          next!.runStates.forEach((run, index) => {
            if ("stored" in run) delivered.set(index, delivered.get(index) ?? JSON.stringify(run))
          })
          for (const [index, run] of delivered)
            expect(JSON.stringify(next!.runStates[index])).toBe(run)
          task = await rowOf(task.id)
          expect(task).toEqual(next)
        }

        expect(
          OPEN.has(task.state),
          `still ${task.state} ${(clock - startedAt) / HOUR} h after start`
        ).toBe(false)
        const count = delivered.size
        expect(task.state).toBe(
          count === 0 ? "failed" : count < runs.length ? "partial" : "succeeded"
        )
        expect(task.costUsd).toBeLessThanOrEqual(task.quoteUsd! + 1e-9)
        if (count === runs.length) {
          expect(task.costUsd).toBeCloseTo(task.quoteUsd!, 9)
          expect(task.failure).toBeNull()
          expect(task.lostRuns).toBe(0)
        }
        if (count === 0) expect(task.costUsd).toBe(0)
      }),
      { numRuns: 300 }
    )
  })

  test("still finishes and bills in full when a file is deleted while other runs are open", async () => {
    const task = await submitted([
      { submit: "done", polls: [] },
      { submit: "done", polls: [] },
      { submit: "pending", polls: ["done"] },
    ])
    expect(task.state).toBe("running")
    const [gone, kept] = filesOf(task.runStates)
    await deleteUserOutputs("admin", [gone!.id])

    const [finished] = await advance([await rowOf(task.id)], "cron")
    expect(finished!.state).toBe("succeeded")
    expect(finished!.costUsd).toBeCloseTo(task.quoteUsd!, 9)
    const files = filesOf(finished!.runStates).map((file) => file.id)
    expect(files).toHaveLength(2)
    expect(files).toContain(kept!.id)
  })
})
