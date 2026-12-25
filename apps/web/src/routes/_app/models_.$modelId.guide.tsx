import { createFileRoute, notFound } from "@tanstack/react-router"
import { modelOf } from "@workspace/model-providers"

import { GuidePage } from "@/components/app/guide-page"

export const Route = createFileRoute("/_app/models_/$modelId/guide")({
  staleTime: Number.POSITIVE_INFINITY,
  loader: ({ params }) => {
    const model = modelOf(params.modelId)
    if (!model?.guide) throw notFound()
    return { title: `${model.name} guide`, text: model.guide }
  },
  head: ({ loaderData }) => ({ meta: [{ title: loaderData?.title }] }),
  component: ModelGuide,
})

function ModelGuide() {
  const { title, text } = Route.useLoaderData()
  return <GuidePage parent={{ label: "Models", to: "/models" }} title={title} text={text} />
}
