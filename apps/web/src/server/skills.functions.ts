import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { signedIn } from "./auth/session.functions"
import { skillBody, skillIndex } from "./skills.server"

export const skillsPage = createServerFn()
  .middleware([signedIn])
  .handler(() => skillIndex())

export const skillPage = createServerFn()
  .middleware([signedIn])
  .validator(z.object({ name: z.string().max(64) }))
  .handler(({ data }) => skillBody(data.name) ?? null)
