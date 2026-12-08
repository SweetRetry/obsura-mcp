import { sql } from "void/db"
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "void/schema-d1"

import { user } from "./auth-schema"

export * from "./auth-schema"

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`
const at = (name: string) => integer(name, { mode: "timestamp_ms" })

export const TASK_STATES = [
  "queued",
  "running",
  "confirming",
  "succeeded",
  "partial",
  "failed",
] as const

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
    modality: text("modality", { enum: ["image", "video", "audio"] }).notNull(),
    prompt: text("prompt").notNull(),
    params: text("params", { mode: "json" })
      .notNull()
      .$type<Record<string, string | number | boolean>>(),
    references: text("references", { mode: "json" })
      .notNull()
      .$type<{ role: string; url: string; mime: string }[]>(),
    runs: integer("runs").notNull(),
    state: text("state", { enum: TASK_STATES }).notNull(),
    providerRef: text("provider_ref"),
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

export const generationOutput = sqliteTable(
  "generation_output",
  {
    id: text("id").primaryKey(),
    taskId: text("task_id")
      .notNull()
      .references(() => generationTask.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("generation_output_task_idx").on(table.taskId)]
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
