import { db } from "void/db"
import { describe, expect, test, vi } from "vite-plus/test"

import { generationTask, user } from "../db/schema"
import { approvalOf } from "../src/server/generation/approval"
import {
  endGrant,
  grantSpend,
  setAutoApprove,
  spendingOf,
} from "../src/server/generation/approval.server"

vi.mock("void/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("void/db")>()),
  db: (await import("./memory-d1")).memoryD1(),
}))

const now = new Date("2026-12-16T08:00:00Z")
const later = new Date("2026-12-16T08:30:00Z")
const earlier = new Date("2026-12-16T07:30:00Z")

describe("approval", () => {
  test("runs a batch at or under the auto-approve limit without asking", () => {
    expect(approvalOf([0.1, 0.2], 0.3, null, now)).toEqual({ approved: true })
  })

  test("asks for a batch above the limit and offers a grant", () => {
    expect(approvalOf([0.25, 0.25], 0.3, null, now)).toEqual({
      approved: false,
      totalUsd: 0.5,
      grantable: true,
    })
  })

  test("always asks for a batch without a fixed price and offers no grant", () => {
    expect(approvalOf([0.01, null], 3, null, now)).toEqual({
      approved: false,
      totalUsd: null,
      grantable: false,
    })
  })

  test("runs a batch the client's grant still covers", () => {
    const grant = { limitUsd: 5, spentUsd: 4, expiresAt: later }
    expect(approvalOf([1], 0.3, grant, now)).toEqual({ approved: true })
  })

  test("asks when the grant has too little left", () => {
    const grant = { limitUsd: 5, spentUsd: 4.5, expiresAt: later }
    expect(approvalOf([1], 0.3, grant, now)).toEqual({
      approved: false,
      totalUsd: 1,
      grantable: true,
    })
  })

  test("ignores an expired grant", () => {
    const grant = { limitUsd: 5, spentUsd: 0, expiresAt: earlier }
    expect(approvalOf([1], 0.3, grant, now)).toEqual({
      approved: false,
      totalUsd: 1,
      grantable: true,
    })
  })

  test("offers no grant for a batch larger than a grant", () => {
    expect(approvalOf([3, 3], 0.3, null, now)).toEqual({
      approved: false,
      totalUsd: 6,
      grantable: false,
    })
  })
})

describe("approval store", () => {
  const HOUR = 3_600_000
  let users = 0

  async function admin() {
    const id = `admin-${++users}`
    const at = new Date()
    await db.insert(user).values({
      id,
      name: id,
      email: `${id}@example.com`,
      emailVerified: true,
      createdAt: at,
      updatedAt: at,
    })
    return id
  }

  const submit = (
    userId: string,
    clientId: string,
    quoteUsd: number | null,
    createdAt: Date,
    costUsd: number | null = null
  ) =>
    db.insert(generationTask).values({
      id: crypto.randomUUID(),
      userId,
      clientId,
      model: "m",
      provider: "p",
      modality: "image",
      prompt: "",
      params: {},
      references: [],
      runs: 1,
      state: "queued",
      quoteUsd,
      costUsd,
      createdAt,
    })

  test("defaults the auto-approve limit to $0.30 and keeps the admin's choice", async () => {
    const id = await admin()
    expect(await spendingOf(id)).toEqual({ autoApproveUsd: 0.3, grants: [] })
    await setAutoApprove(id, 1)
    await setAutoApprove(id, 3)
    expect(await spendingOf(id)).toEqual({ autoApproveUsd: 3, grants: [] })
  })

  test("counts only the granted client's quotes since the grant", async () => {
    const id = await admin()
    const granted = new Date()
    await submit(id, "claude", 9, new Date(granted.getTime() - 60_000))
    await grantSpend(id, "claude", granted)
    const after = new Date(Date.now() + 1_000)
    await submit(id, "claude", 1.25, after)
    await submit(id, "claude", 0.5, after)
    await submit(id, "claude", null, after)
    await submit(id, "cursor", 7, after)
    expect(await spendingOf(id, after)).toEqual({
      autoApproveUsd: 0.3,
      grants: [
        {
          clientId: "claude",
          limitUsd: 5,
          expiresAt: new Date(granted.getTime() + HOUR),
          spentUsd: 1.75,
        },
      ],
    })
  })

  test("counts a settled task at its cost and an open one at its quote", async () => {
    const id = await admin()
    const granted = new Date()
    await grantSpend(id, "claude", granted)
    const after = new Date(Date.now() + 1_000)
    await submit(id, "claude", 0.0262144, after, 0.000048)
    await submit(id, "claude", 0.0262144, after, 0)
    await submit(id, "claude", 0.0262144, after)
    const [grant] = (await spendingOf(id, after)).grants
    expect(grant?.spentUsd).toBeCloseTo(0.0262624, 10)
  })

  test("a fresh grant has spent nothing", async () => {
    const id = await admin()
    const granted = new Date()
    await grantSpend(id, "claude", granted)
    expect((await spendingOf(id, granted)).grants).toEqual([
      {
        clientId: "claude",
        limitUsd: 5,
        expiresAt: new Date(granted.getTime() + HOUR),
        spentUsd: 0,
      },
    ])
  })

  test("a grant past its hour is gone", async () => {
    const id = await admin()
    const granted = new Date()
    await grantSpend(id, "claude", granted)
    expect((await spendingOf(id, new Date(granted.getTime() + HOUR))).grants).toEqual([])
  })

  test("granting again restarts the count and the hour", async () => {
    const id = await admin()
    await grantSpend(id, "claude", new Date())
    await submit(id, "claude", 4, new Date())
    await new Promise((resolve) => setTimeout(resolve, 20))
    const regranted = new Date()
    await grantSpend(id, "claude", regranted)
    expect((await spendingOf(id, regranted)).grants).toEqual([
      {
        clientId: "claude",
        limitUsd: 5,
        expiresAt: new Date(regranted.getTime() + HOUR),
        spentUsd: 0,
      },
    ])
  })

  test("ending a grant removes it", async () => {
    const id = await admin()
    await grantSpend(id, "claude", new Date())
    await endGrant(id, "claude")
    expect((await spendingOf(id)).grants).toEqual([])
  })
})
