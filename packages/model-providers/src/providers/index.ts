import type { MediaModality, MediaModel } from "../lib/model"
import type { Provider, ProviderId } from "../lib/provider"
import { bytedance, bytedanceModels } from "./bytedance"
import { google, googleModels } from "./google"
import { tuzi, tuziModels } from "./tuzi"

export const providers: Provider[] = [bytedance, google, tuzi]

export const models: MediaModel[] = [...bytedanceModels, ...googleModels, ...tuziModels]

const byId = new Map(providers.map((provider) => [provider.id, provider]))
const modelById = new Map(models.map((model) => [model.id, model]))

export function providerOf(id: ProviderId): Provider {
  const provider = byId.get(id)
  if (!provider) throw new RangeError(`Unknown provider: ${id}`)
  return provider
}

export const modelsOf = (modality: MediaModality): MediaModel[] =>
  models.filter((model) => model.modality === modality)

export const modelOf = (id: string): MediaModel | undefined => modelById.get(id)
