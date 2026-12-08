import { createFileRoute, notFound } from "@tanstack/react-router"
import { modelOf } from "@workspace/model-providers"
import { Card, CardContent } from "@workspace/ui/components/card"

import { Markdown } from "@/components/app/markdown"
import { PageHeader } from "@/components/app/page-header"
import { PageShell } from "@/components/app/page-shell"

export const Route = createFileRoute("/_app/models_/$modelId/guide")({
  staleTime: Number.POSITIVE_INFINITY,
  loader: ({ params }) => {
    const model = modelOf(params.modelId)
    if (!model?.guide) throw notFound()
    return { name: model.name, guide: model.guide }
  },
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.name} guide` }] }),
  component: Guide,
})

function Guide() {
  const { name, guide } = Route.useLoaderData()
  return (
    <>
      <PageHeader
        narrow
        crumbs={[{ label: "Models", to: "/models" }, { label: `${name} guide` }]}
      />
      <PageShell narrow>
        <Card>
          <CardContent className="p-6 sm:p-8">
            <Markdown text={guide} />
          </CardContent>
        </Card>
      </PageShell>
    </>
  )
}
