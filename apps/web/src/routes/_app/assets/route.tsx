import { createFileRoute, Link, Outlet } from "@tanstack/react-router"
import { Button } from "@workspace/ui/components/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { ToggleGroup, ToggleGroupItem } from "@workspace/ui/components/toggle-group"
import { ImagesIcon, SearchXIcon } from "lucide-react"
import { z } from "zod"

import { AssetTile } from "@/components/app/asset-tile"
import { ALL, ModelFilter, pageParam, SearchFilter } from "@/components/app/list-filters"
import { PageHeader } from "@/components/app/page-header"
import { PageShell } from "@/components/app/page-shell"
import { Pager } from "@/components/app/pager"
import { useViewer, ViewerProvider } from "@/components/app/viewer-context"
import { JustifiedItem, JustifiedRows } from "@/components/ui/justified-rows"
import { modelName } from "@/lib/format"
import { OUTPUT_MEDIA, type OutputMedia, ratioOf } from "@/lib/output-media"
import { assetsPage } from "@/server/assets.functions"

const MEDIA_LABEL: Record<OutputMedia, string> = { image: "Images", video: "Video", audio: "Audio" }

const search = z.object({
  q: z.string().optional(),
  model: z.string().optional(),
  media: z.enum(OUTPUT_MEDIA).optional(),
  page: z.number().int().min(1).optional(),
})

type Search = z.infer<typeof search>

export const Route = createFileRoute("/_app/assets")({
  validateSearch: search,
  loaderDeps: ({ search: { q, model, media, page } }) => ({ q, model, media, page: page ?? 1 }),
  loader: ({ deps }) => assetsPage({ data: deps }),
  head: () => ({ meta: [{ title: "Assets" }] }),
  component: Assets,
})

type Asset = Awaited<ReturnType<typeof assetsPage>>["assets"][number]

function Assets() {
  const { assets, total, pageSize, models } = Route.useLoaderData()
  const filters = Route.useSearch()
  const navigate = Route.useNavigate()
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const filtered = Boolean(filters.q || filters.model || filters.media)

  const filter = (next: Search) =>
    void navigate({ search: (prev) => ({ ...prev, ...next, page: undefined }) })

  return (
    <ViewerProvider ids={assets.map((asset) => asset.id)}>
      <PageHeader crumbs={[{ label: "Assets" }]} />

      <PageShell>
        <div className="flex flex-wrap items-center gap-2">
          <SearchFilter value={filters.q} label="Search prompts" onChange={(q) => filter({ q })} />
          <ModelFilter
            value={filters.model}
            models={models}
            onChange={(model) => filter({ model })}
          />
          <ToggleGroup
            aria-label="Media"
            variant="segmented"
            size="sm"
            spacing={0}
            value={[filters.media ?? ALL]}
            onValueChange={([value]: string[]) =>
              value && filter({ media: OUTPUT_MEDIA.find((media) => media === value) })
            }
          >
            <ToggleGroupItem value={ALL}>All</ToggleGroupItem>
            {OUTPUT_MEDIA.map((media) => (
              <ToggleGroupItem key={media} value={media}>
                {MEDIA_LABEL[media]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          {filtered && (
            <Button variant="ghost" size="sm" onClick={() => navigate({ search: {} })}>
              Reset
            </Button>
          )}

          {total > 0 && (
            <span className="ml-auto text-xs text-muted-foreground tabular-nums">
              {total.toLocaleString()} {total === 1 ? "asset" : "assets"}
            </span>
          )}
        </div>

        {assets.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">{filtered ? <SearchXIcon /> : <ImagesIcon />}</EmptyMedia>
              <EmptyTitle>{filtered ? "No matching assets" : "No assets yet"}</EmptyTitle>
              <EmptyDescription>
                {filtered
                  ? "Adjust your search or clear active filters."
                  : "Images, video and audio appear here once a model delivers them."}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              {filtered ? (
                <Button variant="secondary" size="sm" onClick={() => navigate({ search: {} })}>
                  Clear filters
                </Button>
              ) : (
                <Button size="sm" render={<Link to="/connect" />} nativeButton={false}>
                  Connect client
                </Button>
              )}
            </EmptyContent>
          </Empty>
        ) : (
          <AssetWall assets={assets} />
        )}

        {pages > 1 && (
          <Pager
            page={filters.page ?? 1}
            pages={pages}
            link={(target) => (
              <Link
                to="/assets"
                search={{ ...filters, page: pageParam(target) }}
                activeOptions={{ includeSearch: true, explicitUndefined: true }}
              />
            )}
            onJump={(target) => navigate({ search: { ...filters, page: pageParam(target) } })}
          />
        )}
      </PageShell>
      <Outlet />
    </ViewerProvider>
  )
}

function AssetWall({ assets }: { assets: Asset[] }) {
  const { captureOrigin } = useViewer()
  return (
    <JustifiedRows>
      {assets.map((asset, index) => (
        <JustifiedItem key={asset.id} ratio={ratioOf(asset.output)}>
          <Link
            to="/assets/$assetId"
            params={{ assetId: asset.id }}
            search
            aria-label={asset.prompt || modelName(asset.model)}
            onClick={(event) => captureOrigin(event.currentTarget)}
            className="group relative block size-full overflow-hidden rounded-lg bg-sidebar outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <AssetTile asset={asset} eager={index < 6} />
          </Link>
        </JustifiedItem>
      ))}
    </JustifiedRows>
  )
}
