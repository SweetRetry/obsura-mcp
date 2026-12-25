import { createServerFn } from "@tanstack/react-start"
import { db } from "void/db"
import { z } from "zod"

import { OUTPUT_MEDIA } from "@/lib/output-media"

import { signedIn } from "./auth/session.functions"
import {
  assetView,
  countOutputs,
  listOutputs,
  modelsDeliveredQuery,
} from "./generation/views.server"

const PAGE = 40

export const assetsPage = createServerFn()
  .middleware([signedIn])
  .validator(
    z.object({
      q: z.string().max(200).optional(),
      model: z.string().max(100).optional(),
      media: z.enum(OUTPUT_MEDIA).optional(),
      page: z.number().int().min(1).max(10_000),
    })
  )
  .handler(async ({ context, data }) => {
    const filter = {
      query: data.q,
      model: data.model,
      media: data.media,
      limit: PAGE,
      offset: (data.page - 1) * PAGE,
    }
    const [rows, delivered, [counted]] = await db.batch([
      listOutputs(context.user.id, filter),
      modelsDeliveredQuery(context.user.id),
      countOutputs(context.user.id, filter),
    ])
    return {
      assets: rows.map(assetView),
      total: counted?.n ?? 0,
      pageSize: PAGE,
      models: delivered.map((row) => row.model).sort(),
    }
  })

export const assetDetail = createServerFn()
  .middleware([signedIn])
  .validator(z.object({ id: z.string().max(64) }))
  .handler(async ({ context, data }) => {
    const [row] = await listOutputs(context.user.id, { id: data.id })
    return row ? assetView(row) : null
  })
