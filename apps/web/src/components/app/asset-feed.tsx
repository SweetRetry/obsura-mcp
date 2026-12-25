import { Link } from "@tanstack/react-router"
import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import { Spinner } from "@workspace/ui/components/spinner"
import { motion } from "motion/react"
import { type ReactNode, useEffect, useEffectEvent, useMemo, useState, useTransition } from "react"

import { useDeletedAssets } from "@/components/app/asset-deletion"
import { SelectionBar, useSelection } from "@/components/app/asset-selection"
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
  const ids = new Set(first.assets.map((asset) => asset.id))
  const overlap = feed.assets.map((asset) => ids.has(asset.id)).lastIndexOf(true)
  const older = overlap < 0 ? [] : feed.assets.slice(overlap + 1)
  return older.length
    ? { first, assets: [...first.assets, ...older], next: feed.next }
    : { ...first, first }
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
  const [endNear, setEndNear] = useState(false)
  if (feed.first !== first) setFeed(withLatest(feed, first))

  const { next } = feed
  const deleted = useDeletedAssets()
  const assets = useMemo(
    () => feed.assets.filter((asset) => !deleted.has(asset.id)),
    [feed.assets, deleted]
  )
  const ids = assets.map((asset) => asset.id)
  const selection = useSelection(ids)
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
  const wantsMore = next !== null && !loading && !failed && (endNear || openNearEnd)
  useEffect(() => {
    if (wantsMore) loadAhead()
  }, [wantsMore, next])

  return (
    <ViewerProvider ids={ids}>
      <AssetWall assets={assets} selection={selection} />
      <motion.div
        aria-live="polite"
        className="flex h-8 items-center justify-center"
        viewport={{ margin: "800px 0px" }}
        onViewportEnter={() => setEndNear(true)}
        onViewportLeave={() => setEndNear(false)}
      >
        {loading && <Spinner aria-label="Loading more assets" />}
        {failed && !loading && (
          <Button variant="outline" size="sm" onClick={load}>
            Couldn't load more. Retry
          </Button>
        )}
      </motion.div>
      <SelectionBar
        selected={selection.selected}
        loaded={ids.length}
        complete={next === null}
        onSelectAll={selection.selectAll}
        onClear={selection.clear}
      />
      {children}
    </ViewerProvider>
  )
}

const assetRatio = (asset: Asset) => ratioOf(asset.output)

function AssetWall({
  assets,
  selection: { selected, selecting, toggle },
}: {
  assets: Asset[]
  selection: ReturnType<typeof useSelection>
}) {
  const { captureOrigin } = useViewer()
  const chosen = new Set(selected)
  return (
    <Masonry items={assets} ratioOf={assetRatio}>
      {(asset, index) => {
        const label = asset.prompt || modelName(asset.model)
        const checked = chosen.has(asset.id)
        return (
          <div className="group/tile relative size-full">
            <Link
              to="/assets/$assetId"
              params={{ assetId: asset.id }}
              search
              resetScroll={false}
              aria-label={label}
              onClick={(event) => {
                if (!selecting) return captureOrigin(event.currentTarget)
                event.preventDefault()
                toggle(asset.id, event.shiftKey)
              }}
              className={`group relative block size-full overflow-hidden rounded-lg bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
                checked ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : ""
              }`}
            >
              <AssetTile asset={asset} eager={index < 8} />
            </Link>
            <span
              className={`absolute top-2.5 left-2.5 rounded-sm ring-1 ring-background transition-opacity duration-200 ${
                selecting
                  ? ""
                  : "opacity-0 group-hover/tile:opacity-100 has-focus-visible:opacity-100 pointer-coarse:opacity-100"
              }`}
            >
              <Checkbox
                aria-label={`Select ${label}`}
                checked={checked}
                onCheckedChange={(_, { event }) =>
                  toggle(asset.id, "shiftKey" in event && event.shiftKey === true)
                }
              />
            </span>
          </div>
        )
      }}
    </Masonry>
  )
}
