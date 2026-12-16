import type { Questions } from "@workspace/model-providers"
import { sql } from "void/db"
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "void/schema-d1"

import type { Run } from "../src/server/generation/runs.server"
import { TASK_STATES } from "../src/lib/task-states"
import { user } from "./auth-schema"

export * from "./auth-schema"

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`
const at = (name: string) => integer(name, { mode: "timestamp_ms" })

export const generationTask = sqliteTable(
  "generation_task",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    clientId: text("client_id"),
    clientKey: text("client_key"),
    model: text("model").notNull(),
    provider: text("provider").notNull(),
    modality: text("modality", { enum: ["image", "video", "audio", "decision"] }).notNull(),
    prompt: text("prompt").notNull(),
    params: text("params", { mode: "json" })
      .notNull()
      .$type<Record<string, string | number | boolean>>(),
    references: text("references", { mode: "json" })
      .notNull()
      .$type<{ role: string; url: string; mime: string }[]>(),
    questions: text("questions", { mode: "json" }).$type<Questions>(),
    runs: integer("runs").notNull(),
    state: text("state", { enum: TASK_STATES }).notNull(),
    runStates: text("run_states", { mode: "json" })
      .notNull()
      .default(sql`'[]'`)
      .$type<Run[]>(),
    failure: text("failure"),
    quoteUsd: real("quote_usd"),
    costUsd: real("cost_usd"),
    price: text("price", { mode: "json" }).$type<unknown>(),
    tokens: integer("tokens"),
    lostRuns: integer("lost_runs").notNull().default(0),
    createdAt: at("created_at").default(now).notNull(),
    startedAt: at("started_at"),
    finishedAt: at("finished_at"),
    confirmUntil: at("confirm_until"),
  },
  (table) => [
    index("generation_task_user_idx").on(table.userId, table.createdAt),
    index("generation_task_state_idx").on(table.state, table.createdAt),
    uniqueIndex("generation_task_client_key_idx").on(table.userId, table.clientKey),
    index("generation_task_user_cost_idx").on(
      table.userId,
      table.createdAt,
      table.model,
      table.state,
      table.quoteUsd,
      table.costUsd,
      table.lostRuns
    ),
    index("generation_task_user_model_idx").on(table.userId, table.model, table.createdAt),
    index("generation_task_user_state_idx").on(table.userId, table.state, table.createdAt),
    index("generation_task_user_client_idx").on(
      table.userId,
      table.clientId,
      table.createdAt,
      table.costUsd
    ),
  ]
)

export const autoApproveLimit = sqliteTable("auto_approve_limit", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  usd: real("usd").notNull(),
})

export const spendGrant = sqliteTable(
  "spend_grant",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    clientId: text("client_id").notNull(),
    limitUsd: real("limit_usd").notNull(),
    createdAt: at("created_at").default(now).notNull(),
    expiresAt: at("expires_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.clientId] })]
)

export const switchedOff = sqliteTable(
  "switched_off",
  {
    kind: text("kind", { enum: ["model", "provider"] }).notNull(),
    id: text("id").notNull(),
    offAt: at("off_at").default(now).notNull(),
  },
  (table) => [primaryKey({ columns: [table.kind, table.id] })]
)
