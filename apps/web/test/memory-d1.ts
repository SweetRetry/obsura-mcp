import { readdirSync, readFileSync } from "node:fs"
import { DatabaseSync, type SQLInputValue, type StatementSync } from "node:sqlite"
import { type AsyncRemoteCallback, drizzle } from "drizzle-orm/sqlite-proxy"

const MIGRATIONS = new URL("../db/migrations/", import.meta.url)

type Method = "run" | "all" | "values" | "get"
type ProxyResult = Awaited<ReturnType<AsyncRemoteCallback>>

function execute(statement: StatementSync, params: unknown[], method: Method): ProxyResult {
  const values = params as SQLInputValue[]
  if (method === "run") {
    statement.run(...values)
    return { rows: [] }
  }
  statement.setReturnArrays(true)
  const rows = method === "get" ? statement.get(...values) : statement.all(...values)
  return { rows } as ProxyResult
}

function rejectRepeatedColumns(statement: StatementSync, sql: string) {
  const names = statement.columns().map((column) => column.name)
  const repeated = names.filter((name, index) => names.indexOf(name) !== index)
  if (repeated.length)
    throw new Error(
      `D1 batch keys each row by column name, so ${repeated.join(", ")} would overwrite an earlier column and shift the values. Alias it or drop one: ${sql}`
    )
}

export function memoryD1() {
  const sqlite = new DatabaseSync(":memory:")
  for (const name of readdirSync(MIGRATIONS)
    .filter((file) => file.endsWith(".sql"))
    .sort())
    sqlite.exec(readFileSync(new URL(name, MIGRATIONS), "utf8"))

  return drizzle(
    async (sql, params, method) => execute(sqlite.prepare(sql), params, method),
    async (queries: { sql: string; params: unknown[]; method: Method }[]) =>
      queries.map(({ sql, params, method }) => {
        const statement = sqlite.prepare(sql)
        rejectRepeatedColumns(statement, sql)
        return execute(statement, params, method)
      })
  )
}
