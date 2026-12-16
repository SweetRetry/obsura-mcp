import { db } from "void/db"
import { expect, test, vi } from "vite-plus/test"

import { generationTask, oauthClient, oauthConsent, user } from "../db/schema"
import { connectedClientsOf } from "../src/server/connect.server"

vi.mock("void/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("void/db")>()),
  db: (await import("./memory-d1")).memoryD1(),
}))

test("lists an authorized client with the day it was consented and its usage", async () => {
  await db.insert(user).values({ id: "admin", name: "Admin", email: "admin@example.com" })
  await db.insert(oauthClient).values({
    id: "row-1",
    clientId: "claude-code",
    name: "Claude Code",
    redirectUris: ["http://localhost:33418/callback"],
    createdAt: new Date("2026-12-01T00:00:00Z"),
  })
  await db.insert(oauthConsent).values({
    id: "consent-1",
    clientId: "claude-code",
    userId: "admin",
    scopes: ["openid"],
    createdAt: new Date("2026-12-10T09:00:00Z"),
  })
  await db.insert(generationTask).values({
    id: "task-1",
    userId: "admin",
    clientId: "claude-code",
    model: "m",
    provider: "p",
    modality: "image",
    prompt: "",
    params: {},
    references: [],
    runs: 1,
    state: "succeeded",
    quoteUsd: 0.03,
    costUsd: 0.03,
    createdAt: new Date("2026-12-12T10:00:00Z"),
  })

  expect(await connectedClientsOf("admin")).toEqual({
    autoApproveUsd: 0.3,
    clients: [
      {
        clientId: "claude-code",
        name: "Claude Code",
        disabled: false,
        consentedAt: "2026-12-10T09:00:00.000Z",
        lastUsed: "2026-12-12T10:00:00.000Z",
        tasks: 1,
        costUsd: 0.03,
        grant: null,
      },
    ],
  })
})
