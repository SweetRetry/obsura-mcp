import { defineQueue } from "void"

import { startTask } from "../src/server/generation/tasks.server"

export const maxBatchSize = 1

export default defineQueue<{ taskId: string }>(async (batch) => {
  for (const message of batch.messages) await startTask(message.body.taskId)
})

declare module "void/queues" {
  interface QueueMap {
    generations: Queue<{ taskId: string }>
  }
}
