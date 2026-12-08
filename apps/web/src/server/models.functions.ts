import { providers } from "@workspace/model-providers"
import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { signedIn } from "./auth/session.functions"
import { configured } from "./generation/provider.server"
import { offOf, setSwitch } from "./generation/switches.server"

export const modelsPage = createServerFn()
  .middleware([signedIn])
  .handler(async () => {
    const off = await offOf()
    return {
      offModels: [...off.models],
      offProviders: [...off.providers],
      keyless: providers.filter((provider) => !configured(provider)).map((provider) => provider.id),
    }
  })

export const switchEntry = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(
    z.object({ kind: z.enum(["model", "provider"]), id: z.string().max(100), on: z.boolean() })
  )
  .handler(async ({ data }) => {
    await setSwitch(data.kind, data.id, data.on)
    return { ok: true }
  })
