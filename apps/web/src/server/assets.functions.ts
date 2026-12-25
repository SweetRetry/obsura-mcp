import { createServerFn } from "@tanstack/react-start"
import { db } from "void/db"
import { z } from "zod"

import { DELETE_LIMIT, OUTPUT_MEDIA } from "@/lib/output-media"

import { signedIn } from "./auth/session.functions"
import { deleteUserOutputs } from "./generation/deletion.server"
import {
  assetView,
  countOutputs,
  listOutputs,
  modelsDeliveredQuery,
  outputCursor,
} from "./generation/views.server"

const PAGE = 24

const filter = z.object({
  q: z.string().max(200).optional(),
  model: z.string().max(100).optional(),
  media: z.enum(OUTPUT_MEDIA).optional(),
})

const cursor = z.object({
  createdAt: z.number().int(),
  taskId: z.string().max(64),
  run: z.number().int(),
  file: z.number().int(),
})

const queryOf = ({ q, ...rest }: z.infer<typeof filter>) => ({
  ...rest,
  query: q,
  limit: PAGE + 1,
})

const pageOf = (rows: Awaited<ReturnType<typeof listOutputs>>) => ({
  assets: rows.slice(0, PAGE).map(assetView),
  next: rows.length > PAGE ? outputCursor(rows[PAGE - 1]!) : null,
})

export type AssetPage = ReturnType<typeof pageOf>

export const assetsPage = createServerFn()
  .middleware([signedIn])
  .validator(filter)
  .handler(async ({ context, data }) => {
    const query = queryOf(data)
    const [rows, delivered, [counted]] = await db.batch([
      listOutputs(context.user.id, query),
      modelsDeliveredQuery(context.user.id),
      countOutputs(context.user.id, query),
    ])
    return {
      first: pageOf(rows),
      total: counted?.n ?? 0,
      models: delivered.map((row) => row.model).sort(),
    }
  })

export const moreAssets = createServerFn()
  .middleware([signedIn])
  .validator(filter.extend({ after: cursor }))
  .handler(async ({ context, data: { after, ...data } }) =>
    pageOf(await listOutputs(context.user.id, { ...queryOf(data), after }))
  )

export const assetDetail = createServerFn()
  .middleware([signedIn])
  .validator(z.object({ id: z.string().max(64) }))
  .handler(async ({ context, data }) => {
    const [row] = await listOutputs(context.user.id, { ids: [data.id] })
    return row ? assetView(row) : null
  })

export const deleteAssets = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ ids: z.array(z.string().max(64)).min(1).max(DELETE_LIMIT) }))
  .handler(async ({ context, data }) => {
    await deleteUserOutputs(context.user.id, data.ids)
    return { ok: true }
  })
