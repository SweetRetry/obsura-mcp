import { createFileRoute, notFound } from "@tanstack/react-router"
import { Card, CardContent } from "@workspace/ui/components/card"

import { Markdown } from "@/components/app/markdown"
import { PageHeader } from "@/components/app/page-header"
import { PageShell } from "@/components/app/page-shell"
import { skillPage } from "@/server/skills.functions"

export const Route = createFileRoute("/_app/skills/$skillName")({
  staleTime: Number.POSITIVE_INFINITY,
  loader: async ({ params }) => {
    const text = await skillPage({ data: { name: params.skillName } })
    if (text === null) throw notFound()
    return { text }
  },
  head: ({ params }) => ({ meta: [{ title: `${params.skillName} skill` }] }),
  component: Skill,
})

function Skill() {
  const { skillName } = Route.useParams()
  const { text } = Route.useLoaderData()
  return (
    <>
      <PageHeader
        width="narrow"
        crumbs={[{ label: "Skills", to: "/skills" }, { label: skillName }]}
      />
      <PageShell width="narrow">
        <Card>
          <CardContent className="p-6 sm:p-8">
            <Markdown text={text} />
          </CardContent>
        </Card>
      </PageShell>
    </>
  )
}
