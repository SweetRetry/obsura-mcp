import { defineQueue } from "void"

import { startTasks } from "../src/server/generation/tasks.server"

export const maxBatchSize = 1

export default defineQueue<{ taskIds: string[] }>(async (batch) => {
  for (const message of batch.messages) await startTasks(message.body.taskIds)
})

declare module "void/queues" {
  interface QueueMap {
    generations: Queue<{ taskIds: string[] }>
  }
}
