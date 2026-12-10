import { defineEnv, string, url } from "void/env"

export default defineEnv({
  BETTER_AUTH_SECRET: string(),
  BETTER_AUTH_URL: url(),
  OUTPUTS_URL: url().optional(),
  GOOGLE_CLIENT_ID: string(),
  GOOGLE_CLIENT_SECRET: string(),
  ADMIN_EMAILS: string(),
  ARK_API_KEY: string().optional(),
  TUZI_API_KEY: string().optional(),
  GOOGLE_AI_STUDIO_API_KEY: string().optional(),
})
