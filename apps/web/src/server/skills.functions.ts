import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { signedIn } from "./auth/session.functions"
import { skillBody } from "./skills.server"

export const skillPage = createServerFn()
  .middleware([signedIn])
  .validator(z.object({ name: z.string().max(64) }))
  .handler(({ data }) => skillBody(data.name) ?? null)
