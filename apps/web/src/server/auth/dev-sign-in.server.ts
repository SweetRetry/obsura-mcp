import { drizzleAdapter } from "@better-auth/drizzle-adapter"
import { betterAuth } from "better-auth"
import { testUtils } from "better-auth/plugins"
import env from "@env"
import { db, eq } from "void/db"

import * as schema from "@db/schema"

const localAdminEmail = () => env.ADMIN_EMAILS.split(",")[0]!.trim().toLowerCase()

export async function devSignIn(to: string): Promise<Response> {
  const auth = betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    database: drizzleAdapter(db, { provider: "sqlite", schema }),
    plugins: [testUtils()],
  })
  const { test } = await auth.$context
  const email = localAdminEmail()
  const [found] = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.email, email))
  const userId =
    found?.id ??
    (await test.saveUser(test.createUser({ email, name: "Local admin", emailVerified: true }))).id
  const { cookies } = await test.login({ userId })
  const headers = new Headers({ location: to.startsWith("/") ? to : "/" })
  for (const cookie of cookies)
    headers.append("set-cookie", `${cookie.name}=${cookie.value}; Path=/; HttpOnly; SameSite=Lax`)
  return new Response(null, { status: 302, headers })
}
