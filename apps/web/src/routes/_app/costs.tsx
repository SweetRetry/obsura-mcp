import { createFileRoute, redirect } from "@tanstack/react-router"
import { z } from "zod"

export const Route = createFileRoute("/_app/costs")({
  validateSearch: z.object({ days: z.number().int().min(1).max(366).optional() }),
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/", search })
  },
})
