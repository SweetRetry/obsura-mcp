import { createFileRoute, Link, Outlet, useParams } from "@tanstack/react-router"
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

import { AssetDeletionProvider } from "@/components/app/asset-deletion"
import { AssetFeed } from "@/components/app/asset-feed"
import { ALL, ModelFilter, SearchFilter } from "@/components/app/list-filters"
import { PageHeader } from "@/components/app/page-header"
import { PageShell } from "@/components/app/page-shell"
import { OUTPUT_MEDIA, type OutputMedia } from "@/lib/output-media"
import { assetsPage, moreAssets } from "@/server/assets.functions"

const MEDIA_LABEL: Record<OutputMedia, string> = { image: "Images", video: "Video", audio: "Audio" }

const search = z.object({
  q: z.string().optional(),
  model: z.string().optional(),
  media: z.enum(OUTPUT_MEDIA).optional(),
})

type Search = z.infer<typeof search>

export const Route = createFileRoute("/_app/assets")({
  validateSearch: search,
  loaderDeps: ({ search: { q, model, media } }) => ({ q, model, media }),
  loader: async ({ deps }) => ({ ...(await assetsPage({ data: deps })), shown: deps }),
  head: () => ({ meta: [{ title: "Assets" }] }),
  component: Assets,
})

function Assets() {
  const { first, total, models, shown } = Route.useLoaderData()
  const { assetId } = useParams({ strict: false })
  const filters = Route.useSearch()
  const navigate = Route.useNavigate()
  const filtered = Boolean(filters.q || filters.model || filters.media)

  const filter = (next: Search) => void navigate({ search: (prev) => ({ ...prev, ...next }) })

  return (
    <AssetDeletionProvider>
      <PageHeader width="wide" crumbs={[{ label: "Assets" }]} />

      <PageShell width="wide">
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

        {total === 0 ? (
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
          <AssetFeed
            key={JSON.stringify(shown)}
            first={first}
            loadMore={(after) => moreAssets({ data: { ...shown, after } })}
            openId={assetId}
          >
            <Outlet />
          </AssetFeed>
        )}
      </PageShell>
      {total === 0 && <Outlet />}
    </AssetDeletionProvider>
  )
}
