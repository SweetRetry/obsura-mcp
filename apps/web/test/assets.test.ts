import { db } from "void/db"
import { beforeAll, expect, test, vi } from "vite-plus/test"

import { generationTask, user } from "../db/schema"
import {
  assetView,
  countOutputs,
  listOutputs,
  type OutputCursor,
  outputCursor,
} from "../src/server/generation/views.server"

vi.mock("void/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("void/db")>()),
  db: (await import("./memory-d1")).memoryD1(),
}))

const task = {
  model: "m",
  provider: "p",
  modality: "image" as const,
  params: {},
  references: [],
  runs: 1,
  state: "succeeded" as const,
}

vi.mock("@env", () => ({ default: { BETTER_AUTH_URL: "https://obsura.test" } }))

beforeAll(async () => {
  await db.insert(user).values([
    { id: "ann", name: "Ann", email: "ann@example.com" },
    { id: "bob", name: "Bob", email: "bob@example.com" },
  ])
  await db.insert(generationTask).values([
    {
      ...task,
      id: "older",
      userId: "ann",
      prompt: "a red fox",
      runs: 3,
      state: "partial",
      runStates: [
        { stored: [{ id: "a1", mime: "image/png", bytes: 10, width: 4, height: 2 }] },
        { failed: "Refused" },
        {
          stored: [
            { id: "a2", mime: "image/png", bytes: 20 },
            { id: "a3", mime: "video/mp4", bytes: 30, session: "provider-session" },
          ],
        },
      ],
      createdAt: new Date("2026-12-01T00:00:00Z"),
    },
    {
      ...task,
      id: "newer",
      userId: "ann",
      prompt: "a blue whale",
      runStates: [{ stored: [{ id: "a4", mime: "image/png", bytes: 40 }] }],
      createdAt: new Date("2026-12-02T00:00:00Z"),
    },
    {
      ...task,
      id: "older-same-batch",
      userId: "ann",
      prompt: "a green frog",
      runStates: [{ stored: [{ id: "a5", mime: "image/png", bytes: 45 }] }],
      createdAt: new Date("2026-12-01T00:00:00Z"),
    },
    {
      ...task,
      id: "failed",
      userId: "ann",
      prompt: "a red fox",
      state: "failed",
      runStates: [{ failed: "Refused" }],
    },
    {
      ...task,
      id: "bobs",
      userId: "bob",
      prompt: "a red fox",
      runStates: [{ stored: [{ id: "b1", mime: "image/png", bytes: 50 }] }],
    },
  ])
})

const idsOf = async (filter: Parameters<typeof listOutputs>[1]) =>
  (await listOutputs("ann", { limit: 10, ...filter })).map((row) => row.file.id)

test("lists every file the user's tasks delivered, newest task first", async () => {
  expect(await idsOf({})).toEqual(["a4", "a1", "a2", "a3", "a5"])
  expect(await countOutputs("ann", {})).toEqual([{ n: 5 }])
})

test("walks the feed one file at a time without a gap or a repeat, even inside one batch", async () => {
  const walked: string[] = []
  let after: OutputCursor | undefined
  for (;;) {
    const [row] = await listOutputs("ann", { limit: 1, after })
    if (!row) break
    walked.push(row.file.id)
    after = outputCursor(row)
  }
  expect(walked).toEqual(["a4", "a1", "a2", "a3", "a5"])
})

test("filters by prompt and by media", async () => {
  expect(await idsOf({ query: "fox" })).toEqual(["a1", "a2", "a3"])
  expect(await idsOf({ media: "video" })).toEqual(["a3"])
})

test("never opens another user's file by its id", async () => {
  expect(await idsOf({ id: "a2" })).toEqual(["a2"])
  expect(await idsOf({ id: "b1" })).toEqual([])
})

test("keeps the provider session out of what the page receives", async () => {
  const [row] = await listOutputs("ann", { id: "a3" })
  expect(row!.file.session).toBe("provider-session")
  expect(JSON.stringify(assetView(row!))).not.toContain("provider-session")
})
