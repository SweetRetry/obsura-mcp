import { readdirSync, readFileSync } from "node:fs"
import { DatabaseSync, type SQLInputValue } from "node:sqlite"
import { drizzle } from "drizzle-orm/sqlite-proxy"

const MIGRATIONS = new URL("../db/migrations/", import.meta.url)

type Method = "run" | "all" | "values" | "get"

export function memoryD1() {
  const sqlite = new DatabaseSync(":memory:")
  for (const name of readdirSync(MIGRATIONS)
    .filter((file) => file.endsWith(".sql"))
    .sort())
    sqlite.exec(readFileSync(new URL(name, MIGRATIONS), "utf8"))

  const query = (sql: string, params: unknown[], method: Method) => {
    const statement = sqlite.prepare(sql)
    const values = params as SQLInputValue[]
    if (method === "run") {
      statement.run(...values)
      return { rows: [] }
    }
    statement.setReturnArrays(true)
    return { rows: method === "get" ? statement.get(...values) : statement.all(...values) }
  }

  return drizzle(
    async (sql, params, method) => query(sql, params, method),
    async (queries) => queries.map(({ sql, params, method }) => query(sql, params, method))
  )
}
