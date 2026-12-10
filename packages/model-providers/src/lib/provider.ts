export type ProviderId = "bytedance" | "google" | "tuzi"

export type Provider = {
  id: ProviderId
  name: string
  baseUrl: string
  keyEnv: string
  keyHeader?: "x-goog-api-key"
}
