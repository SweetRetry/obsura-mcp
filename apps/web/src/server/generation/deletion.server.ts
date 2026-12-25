import { generationTask } from "@db/schema"
import { and, db, eq, sql } from "void/db"

import { log } from "../log.server"
import { type Deleted, deleteOutputs } from "./runs.server"
import { listOutputs } from "./views.server"

const DELETED = JSON.stringify({ deleted: true } satisfies Deleted)

export async function deleteUserOutputs(userId: string, ids: string[]) {
  const found = await listOutputs(userId, { ids, limit: ids.length })
  const [first, ...rest] = found.map(({ taskId, run, position }) =>
    db
      .update(generationTask)
      .set({
        runStates: sql`json_set(${generationTask.runStates}, ${`$[${run}].stored[${position}]`}, json(${DELETED}))`,
      })
      .where(and(eq(generationTask.id, taskId), eq(generationTask.userId, userId)))
  )
  if (!first) return
  await deleteOutputs(found.map(({ file }) => file.id))
  await db.batch([first, ...rest])
  log("outputs.deleted", { user: userId, ids: found.map(({ file }) => file.id) })
}
