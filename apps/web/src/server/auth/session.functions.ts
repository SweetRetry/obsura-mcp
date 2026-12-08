import { redirect } from "@tanstack/react-router"
import { createMiddleware, createServerFn } from "@tanstack/react-start"
import { getRequest } from "@tanstack/react-start/server"

import { getAuth } from "./auth.server"

const userOfRequest = async () => {
  const session = await getAuth().api.getSession({ headers: getRequest().headers })
  return session ? { id: session.user.id, email: session.user.email } : null
}

export const signedIn = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const user = await userOfRequest()
  if (!user) throw redirect({ to: "/sign-in" })
  return next({ context: { user } })
})

export const currentUser = createServerFn().handler(userOfRequest)
