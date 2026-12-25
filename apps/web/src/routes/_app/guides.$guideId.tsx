import { createFileRoute, notFound } from "@tanstack/react-router"
import { assetGuideOf } from "@workspace/model-providers"

import { GuidePage } from "@/components/app/guide-page"

export const Route = createFileRoute("/_app/guides/$guideId")({
  staleTime: Number.POSITIVE_INFINITY,
  loader: ({ params }) => {
    const guide = assetGuideOf(params.guideId)
    if (!guide) throw notFound()
    return { title: `${guide.name} guide`, text: guide.text }
  },
  head: ({ loaderData }) => ({ meta: [{ title: loaderData?.title }] }),
  component: AssetGuide,
})

function AssetGuide() {
  const { title, text } = Route.useLoaderData()
  return <GuidePage parent={{ label: "Connect", to: "/connect" }} title={title} text={text} />
}
