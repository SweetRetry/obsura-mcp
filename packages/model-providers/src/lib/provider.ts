export type ProviderId = "bytedance" | "tuzi"

export type Provider = {
  id: ProviderId
  name: string
  baseUrl: string
  keyEnv: string
}
