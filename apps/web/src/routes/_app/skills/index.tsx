import { createFileRoute, Link } from "@tanstack/react-router"
import { models } from "@workspace/model-providers"
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card"
import { WorkflowIcon } from "lucide-react"

import { ModelLogo } from "@/components/app/model-label"
import { PageHeader } from "@/components/app/page-header"
import { PageShell } from "@/components/app/page-shell"
import { skillsPage } from "@/server/skills.functions"

export const Route = createFileRoute("/_app/skills/")({
  staleTime: Number.POSITIVE_INFINITY,
  loader: () => skillsPage(),
  head: () => ({ meta: [{ title: "Skills" }] }),
  component: Skills,
})

type Skill = Awaited<ReturnType<typeof skillsPage>>[number]

const modelsOf = (skill: Skill) => models.filter((model) => model.skill === skill.name)

function Skills() {
  const skills = Route.useLoaderData()
  return (
    <>
      <PageHeader crumbs={[{ label: "Skills" }]} />
      <PageShell>
        <p className="text-sm text-pretty text-muted-foreground">
          Know-how your MCP client loads when a task needs it.
        </p>
        <SkillGroup
          title="Workflows"
          skills={skills.filter((skill) => modelsOf(skill).length === 0)}
        />
        <SkillGroup
          title="Model prompting"
          skills={skills.filter((skill) => modelsOf(skill).length > 0)}
        />
      </PageShell>
    </>
  )
}

function SkillGroup({ title, skills }: { title: string; skills: Skill[] }) {
  if (skills.length === 0) return null
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <span className="text-xs text-subtle-foreground tabular-nums">{skills.length}</span>
      </CardHeader>
      <CardContent className="px-0 pb-0">
        <ul className="divide-y divide-border/60">
          {skills.map((skill) => (
            <li key={skill.name}>
              <SkillRow skill={skill} />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

function SkillRow({ skill }: { skill: Skill }) {
  const users = modelsOf(skill)
  const maker = users[0]?.maker
  return (
    <Link
      to="/skills/$skillName"
      params={{ skillName: skill.name }}
      className="flex gap-3 px-5 py-4 transition-colors hover:bg-surface-2/45"
    >
      <span className="flex h-5 items-center text-muted-foreground">
        {maker ? (
          <ModelLogo maker={maker} className="size-4" />
        ) : (
          <WorkflowIcon className="size-4" aria-hidden="true" />
        )}
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-sm font-medium text-foreground">{skill.name}</span>
        <span className="max-w-3xl text-sm text-pretty text-muted-foreground">
          {skill.description}
        </span>
        {users.length > 0 && (
          <span className="text-xs text-subtle-foreground">
            {users.map((model) => model.name).join(", ")}
          </span>
        )}
      </span>
    </Link>
  )
}
