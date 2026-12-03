import { defineScheduled } from "void"

import { advanceDue } from "../src/server/generation/tasks.server"

export const cron = "* * * * *"

export default defineScheduled(async () => {
  await advanceDue()
})
