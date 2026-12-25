import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router"
import { Button } from "@workspace/ui/components/button"
import { ScrollTextIcon } from "lucide-react"

import { Facts, PromptFact, Row } from "@/components/app/facts"
import { LocalTime } from "@/components/app/local-time"
import { ModelLabel } from "@/components/app/model-label"
import { OutputCaption, OutputNotes, OutputPlayer, seconds } from "@/components/app/output-view"
import { Viewer } from "@/components/app/viewer"
import { FitFrame } from "@/components/ui/fit-frame"
import { fileSize, modelName } from "@/lib/format"
import { ratioOf } from "@/lib/output-media"
import { assetDetail } from "@/server/assets.functions"

export const Route = createFileRoute("/_app/assets/$assetId")({
  staleTime: Number.POSITIVE_INFINITY,
  loader: async ({ params }) => {
    const asset = await assetDetail({ data: { id: params.assetId } })
    if (!asset) throw notFound()
    return asset
  },
  head: () => ({ meta: [{ title: "Asset" }] }),
  component: AssetView,
})

function AssetView() {
  const { id, taskId, model, prompt, createdAt, output } = Route.useLoaderData()
  const navigate = Route.useNavigate()
  const router = useRouter()
  const asset = (assetId: string) =>
    ({ to: "/assets/$assetId", params: { assetId }, search: true }) as const

  return (
    <Viewer
      id={id}
      title={modelName(model)}
      meta={<ModelLabel id={model} className="text-sm font-medium" />}
      aside={
        <>
          <PromptFact prompt={prompt} />
          <Facts title="File">
            {output.width && output.height ? (
              <Row label="Dimensions">
                {output.width} × {output.height}
              </Row>
            ) : null}
            {output.durationMs ? <Row label="Duration">{seconds(output.durationMs)}</Row> : null}
            <Row label="Format">{output.mime}</Row>
            <Row label="Size">{fileSize(output.bytes)}</Row>
            <Row label="Created">
              <LocalTime iso={createdAt} />
            </Row>
          </Facts>
        </>
      }
      onPreload={(target) => router.preloadRoute(asset(target))}
      onGo={(target) => void navigate({ ...asset(target), replace: true, resetScroll: false })}
      onClosed={() => void navigate({ to: "/assets", search: true, resetScroll: false })}
    >
      <div className="flex flex-1 flex-col gap-5 lg:h-full">
        <div
          className={`grid ${output.text ? "shrink-0" : "lg:min-h-0 lg:flex-1 lg:auto-rows-fr"}`}
        >
          <FitFrame
            ratio={ratioOf(output)}
            caption={
              <>
                <OutputCaption output={output} />
                <Button
                  variant="ghost"
                  size="sm"
                  render={<Link to="/log/$taskId" params={{ taskId }} />}
                  nativeButton={false}
                >
                  <ScrollTextIcon data-icon="inline-start" />
                  View in log
                </Button>
              </>
            }
          >
            <OutputPlayer output={output} alt={prompt} priority />
          </FitFrame>
        </div>
        {output.text && (
          <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            <OutputNotes text={output.text} />
          </div>
        )}
      </div>
    </Viewer>
  )
}
