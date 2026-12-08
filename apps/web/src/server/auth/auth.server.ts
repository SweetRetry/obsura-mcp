import { drizzleAdapter } from "@better-auth/drizzle-adapter"
import { mcp } from "@better-auth/mcp"
import { betterAuth } from "better-auth"
import { jwt } from "better-auth/plugins"
import { tanstackStartCookies } from "better-auth/tanstack-start"
import env from "@env"
import { db, eq } from "void/db"

import * as schema from "@db/schema"

export const mcpResource = () => `${env.BETTER_AUTH_URL}/mcp`

let adminEmails: { raw: string; set: Set<string> } | undefined

const isAdmin = (email: string, verified: boolean) => {
  if (!verified) return false
  if (adminEmails?.raw !== env.ADMIN_EMAILS) {
    adminEmails = {
      raw: env.ADMIN_EMAILS,
      set: new Set(
        env.ADMIN_EMAILS.split(",")
          .map((allowed) => allowed.trim().toLowerCase())
          .filter(Boolean)
      ),
    }
  }
  return adminEmails.set.has(email.toLowerCase())
}

const create = () =>
  betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    database: drizzleAdapter(db, { provider: "sqlite", schema }),
    session: { cookieCache: { enabled: true, maxAge: 5 * 60 } },
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        prompt: "select_account",
      },
    },
    databaseHooks: {
      user: {
        create: { before: async (user) => isAdmin(user.email, user.emailVerified) },
      },
      session: {
        create: {
          before: async (session) => {
            const [owner] = await db
              .select({ email: schema.user.email, verified: schema.user.emailVerified })
              .from(schema.user)
              .where(eq(schema.user.id, session.userId))
            return !!owner && isAdmin(owner.email, owner.verified)
          },
        },
      },
    },
    disabledPaths: ["/token"],
    plugins: [
      jwt({ disableSettingJwtHeader: true }),
      mcp({
        loginPage: "/sign-in",
        consentPage: "/consent",
        resource: mcpResource(),
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        clientRegistrationDefaultApplicationType: "infer",
      }),
      tanstackStartCookies(),
    ],
  })

let instance: ReturnType<typeof create> | undefined

export const getAuth = () => (instance ??= create())
