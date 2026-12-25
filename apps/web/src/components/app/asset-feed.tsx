import { Link } from "@tanstack/react-router"
import { Button } from "@workspace/ui/components/button"
import { Spinner } from "@workspace/ui/components/spinner"
import { motion } from "motion/react"
import { type ReactNode, useEffect, useEffectEvent, useState, useTransition } from "react"

import { AssetTile } from "@/components/app/asset-tile"
import { useViewer, ViewerProvider } from "@/components/app/viewer-context"
import { Masonry } from "@/components/ui/masonry"
import { modelName } from "@/lib/format"
import { ratioOf } from "@/lib/output-media"
import type { AssetPage } from "@/server/assets.functions"

type Asset = AssetPage["assets"][number]
type Feed = AssetPage & { first: AssetPage }

const LOAD_AHEAD = 4

const unseen = (seen: Asset[], assets: Asset[]) => {
  const ids = new Set(seen.map((asset) => asset.id))
  return assets.filter((asset) => !ids.has(asset.id))
}

function withLatest(feed: Feed, first: AssetPage): Feed {
  const latest = unseen(feed.assets, first.assets)
  return latest.length === first.assets.length
    ? { ...first, first }
    : { ...feed, first, assets: [...latest, ...feed.assets] }
}

export function AssetFeed({
  first,
  loadMore,
  openId,
  children,
}: {
  first: AssetPage
  loadMore: (after: NonNullable<AssetPage["next"]>) => Promise<AssetPage>
  openId: string | undefined
  children: ReactNode
}) {
  const [feed, setFeed] = useState<Feed>({ ...first, first })
  const [loading, startLoading] = useTransition()
  const [failed, setFailed] = useState(false)
  if (feed.first !== first) setFeed(withLatest(feed, first))

  const { assets, next } = feed
  const openNearEnd =
    openId !== undefined && assets.slice(-LOAD_AHEAD).some((asset) => asset.id === openId)

  const load = () => {
    if (!next || loading) return
    startLoading(async () => {
      try {
        const more = await loadMore(next)
        setFeed((prev) => ({
          ...prev,
          assets: [...prev.assets, ...unseen(prev.assets, more.assets)],
          next: more.next,
        }))
        setFailed(false)
      } catch {
        setFailed(true)
      }
    })
  }
  const loadAhead = useEffectEvent(load)
  useEffect(() => {
    if (openNearEnd) loadAhead()
  }, [openNearEnd])

  return (
    <ViewerProvider ids={assets.map((asset) => asset.id)}>
      <AssetWall assets={assets} />
      {next && (
        <motion.div
          key={`${next.taskId}-${next.run}-${next.file}`}
          viewport={{ margin: "800px 0px" }}
          onViewportEnter={load}
        />
      )}
      <div aria-live="polite" className="flex h-8 items-center justify-center">
        {loading && <Spinner aria-label="Loading more assets" />}
        {failed && !loading && (
          <Button variant="outline" size="sm" onClick={load}>
            Couldn't load more. Retry
          </Button>
        )}
      </div>
      {children}
    </ViewerProvider>
  )
}

const assetRatio = (asset: Asset) => ratioOf(asset.output)

function AssetWall({ assets }: { assets: Asset[] }) {
  const { captureOrigin } = useViewer()
  return (
    <Masonry items={assets} ratioOf={assetRatio}>
      {(asset, index) => (
        <Link
          to="/assets/$assetId"
          params={{ assetId: asset.id }}
          search
          resetScroll={false}
          aria-label={asset.prompt || modelName(asset.model)}
          onClick={(event) => captureOrigin(event.currentTarget)}
          className="group relative block size-full overflow-hidden rounded-lg bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <AssetTile asset={asset} eager={index < 8} />
        </Link>
      )}
    </Masonry>
  )
}
