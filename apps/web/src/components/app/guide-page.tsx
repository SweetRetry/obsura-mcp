import { Card, CardContent } from "@workspace/ui/components/card"

import { Markdown } from "./markdown"
import { PageHeader } from "./page-header"
import { PageShell } from "./page-shell"

export function GuidePage({
  parent,
  title,
  text,
}: {
  parent: { label: string; to: string }
  title: string
  text: string
}) {
  return (
    <>
      <PageHeader narrow crumbs={[parent, { label: title }]} />
      <PageShell narrow>
        <Card>
          <CardContent className="p-6 sm:p-8">
            <Markdown text={text} />
          </CardContent>
        </Card>
      </PageShell>
    </>
  )
}
