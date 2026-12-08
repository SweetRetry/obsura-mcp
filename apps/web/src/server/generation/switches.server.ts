import { switchedOff } from "@db/schema"
import type { MediaModel } from "@workspace/model-providers"
import { and, db, eq } from "void/db"

export type Off = { models: Set<string>; providers: Set<string> }

export type SwitchKind = (typeof switchedOff.$inferSelect)["kind"]

export const switchedOffQuery = () => db.select().from(switchedOff)

export function toOff(rows: (typeof switchedOff.$inferSelect)[]): Off {
  const models = new Set<string>()
  const providers = new Set<string>()
  for (const row of rows) {
    if (row.kind === "model") models.add(row.id)
    else providers.add(row.id)
  }
  return { models, providers }
}

export async function offOf(): Promise<Off> {
  return toOff(await switchedOffQuery())
}

export const isOn = (off: Off, model: MediaModel) =>
  !off.models.has(model.id) && !off.providers.has(model.provider)

export async function setSwitch(kind: SwitchKind, id: string, on: boolean) {
  if (on)
    await db.delete(switchedOff).where(and(eq(switchedOff.kind, kind), eq(switchedOff.id, id)))
  else await db.insert(switchedOff).values({ kind, id }).onConflictDoNothing()
}
