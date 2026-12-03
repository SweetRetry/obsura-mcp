import { createFileRoute, notFound } from "@tanstack/react-router"
import { modelOf } from "@workspace/model-providers"

import { Markdown } from "@/components/app/markdown"
import { PageHeader } from "@/components/app/page-header"

export const Route = createFileRoute("/_app/models_/$modelId/guide")({
  loader: ({ params }) => {
    const model = modelOf(params.modelId)
    if (!model?.guide) throw notFound()
    return { name: model.name, guide: model.guide }
  },
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.name} guide` }] }),
  component: Guide,
})

/** The guide an MCP client reads before it writes a prompt for this model, word for word. */
function Guide() {
  const { name, guide } = Route.useLoaderData()
  return (
    <>
      <PageHeader crumbs={[{ label: "Models", to: "/models" }, { label: `${name} guide` }]} />
      <div className="p-4 lg:p-6">
        <Markdown text={guide} />
      </div>
    </>
  )
}
