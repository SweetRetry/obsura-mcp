import { createFileRoute, Link, linkOptions, useRouter } from "@tanstack/react-router"
import { assetGuides, models } from "@workspace/model-providers"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/ui/components/alert-dialog"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs"
import { ArrowUpRightIcon, BookOpenIcon, TerminalIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { CopyButton } from "@/components/app/copy-button"
import { PageHeader } from "@/components/app/page-header"
import { PageShell } from "@/components/app/page-shell"
import { ago, spend } from "@/lib/format"
import {
  connection,
  endClientGrant,
  revokeClient,
  setAutoApproveLimit,
} from "@/server/connect.functions"
import { AUTO_APPROVE_CHOICES } from "@/server/generation/approval"

function guideTitle(guide: string, fallback: string) {
  const heading = /^#\s+(.+)$/m.exec(guide)?.[1]?.trim()
  return heading ? heading.replace(/\s+prompt guide$/i, "") : fallback
}

function modelGuides() {
  const seen = new Set<string>()
  return models.flatMap((model) => {
    if (!model.guide || seen.has(model.guide)) return []
    seen.add(model.guide)
    return [
      {
        title: guideTitle(model.guide, model.name),
        link: linkOptions({ to: "/models/$modelId/guide", params: { modelId: model.id } }),
      },
    ]
  })
}

const GUIDES = [
  ...assetGuides.map(({ id, name }) => ({
    title: name,
    link: linkOptions({ to: "/guides/$guideId", params: { guideId: id } }),
  })),
  ...modelGuides(),
]

export const Route = createFileRoute("/_app/connect")({
  staleTime: 30_000,
  loader: () => connection(),
  head: () => ({ meta: [{ title: "Connect" }] }),
  component: Connect,
})

function Connect() {
  const { mcpUrl, tools, clients, autoApproveUsd } = Route.useLoaderData()
  const cliCommand = `claude mcp add --transport http --scope user obsura ${mcpUrl}`
  const jsonConfig = JSON.stringify(
    { mcpServers: { obsura: { type: "http", url: mcpUrl } } },
    null,
    2
  )

  return (
    <>
      <PageHeader crumbs={[{ label: "Connect" }]} />

      <PageShell>
        <Card>
          <CardHeader className="gap-1">
            <CardTitle className="text-sm font-medium">MCP endpoint</CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="claude">
              <TabsList>
                <TabsTrigger value="claude">Claude Code</TabsTrigger>
                <TabsTrigger value="url">HTTP URL</TabsTrigger>
                <TabsTrigger value="json">JSON</TabsTrigger>
              </TabsList>
              <TabsContent value="claude">
                <CodeSnippet text={cliCommand} label="Copy Claude Code command" />
              </TabsContent>
              <TabsContent value="url">
                <CodeSnippet text={mcpUrl} label="Copy MCP URL" />
              </TabsContent>
              <TabsContent value="json">
                <CodeSnippet text={jsonConfig} label="Copy JSON config" multiline />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <AutoApproveCard usd={autoApproveUsd} />

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-sm font-medium">Authorized clients</CardTitle>
            <span className="text-xs text-subtle-foreground tabular-nums">{clients.length}</span>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {clients.length === 0 ? (
              <div className="px-5 pb-6 text-sm text-muted-foreground">No connected clients.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Client</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="hidden sm:table-cell">Authorized</TableHead>
                    <TableHead>Last used</TableHead>
                    <TableHead className="text-right">Tasks</TableHead>
                    <TableHead className="text-right">Spend</TableHead>
                    <TableHead className="pr-5" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {clients.map((client) => (
                    <TableRow key={client.clientId}>
                      <TableCell className="pl-5">
                        <span className="font-medium text-foreground">
                          {client.name ?? "Unnamed client"}
                        </span>
                        <span className="block font-mono text-xs text-subtle-foreground">
                          {client.clientId.slice(0, 12)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                          <span
                            aria-hidden="true"
                            className={`size-1.5 rounded-full ${client.disabled ? "bg-subtle-foreground" : "bg-success"}`}
                          />
                          <span
                            className={
                              client.disabled ? "text-subtle-foreground" : "text-foreground"
                            }
                          >
                            {client.disabled ? "Revoked" : "Active"}
                          </span>
                        </span>
                        {client.grant && (
                          <span className="block text-xs text-muted-foreground tabular-nums">
                            Auto-approve {spend(client.grant.leftUsd)} left, ends{" "}
                            {ago(client.grant.expiresAt)}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="hidden text-xs sm:table-cell">
                        <span className="text-muted-foreground">
                          {client.consentedAt ? ago(client.consentedAt) : "—"}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="text-muted-foreground">
                          {client.lastUsed ? ago(client.lastUsed) : "Never"}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {client.tasks.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {spend(client.costUsd)}
                      </TableCell>
                      <TableCell className="pr-5">
                        <div className="flex justify-end gap-2">
                          {client.grant && <EndGrantButton clientId={client.clientId} />}
                          {!client.disabled && (
                            <RevokeButton clientId={client.clientId} name={client.name} />
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">Tools</CardTitle>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              <ul className="divide-y divide-border/60">
                {tools.map((tool) => (
                  <li key={tool.name} className="flex flex-col gap-1 px-5 py-3">
                    <div className="flex items-center gap-2">
                      <TerminalIcon
                        className="size-3.5 text-subtle-foreground"
                        aria-hidden="true"
                      />
                      <code className="font-mono text-xs font-medium text-foreground">
                        {tool.name}
                      </code>
                    </div>
                    <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                      {tool.description}
                    </p>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card className="h-fit">
            <CardHeader>
              <CardTitle className="text-sm font-medium">Prompt guides</CardTitle>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              <ul className="divide-y divide-border/60">
                {GUIDES.map((guide) => (
                  <li key={guide.title}>
                    <Link
                      {...guide.link}
                      className="group flex items-center justify-between gap-2 px-5 py-3 text-sm text-foreground transition-colors hover:bg-surface-2/45"
                    >
                      <span className="inline-flex items-center gap-2">
                        <BookOpenIcon
                          className="size-3.5 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span>{guide.title}</span>
                      </span>
                      <ArrowUpRightIcon className="size-3.5 text-subtle-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </PageShell>
    </>
  )
}

function CodeSnippet({
  text,
  label,
  multiline = false,
}: {
  text: string
  label: string
  multiline?: boolean
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border border-border/80 bg-sidebar px-3.5 py-2.5">
      <pre
        className={`min-w-0 flex-1 overflow-x-auto font-mono text-xs leading-relaxed text-foreground ${
          multiline ? "whitespace-pre" : "whitespace-nowrap"
        }`}
      >
        <code>{text}</code>
      </pre>
      <CopyButton text={text} label={label} />
    </div>
  )
}

const choiceLabel = (usd: number) => (usd === 0 ? "Always ask" : `Up to ${spend(usd)}`)

function AutoApproveCard({ usd }: { usd: number }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-medium">Auto-approve</CardTitle>
        <CardDescription>
          A batch quoted at or under this runs without asking. Larger batches, and ones without a
          fixed price, ask you to confirm in the client, where you can also approve one client for
          an hour. A client that can&apos;t ask is refused.
        </CardDescription>
        <CardAction>
          <Select
            value={String(usd)}
            disabled={pending}
            onValueChange={async (value) => {
              setPending(true)
              await setAutoApproveLimit({
                data: { usd: Number(value) as (typeof AUTO_APPROVE_CHOICES)[number] },
              })
              await router.invalidate({ filter: (match) => match.routeId === Route.id })
              setPending(false)
              toast.success("Auto-approve limit saved")
            }}
          >
            <SelectTrigger aria-label="Auto-approve limit" className="w-36">
              <SelectValue>{(value: string) => choiceLabel(Number(value))}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {AUTO_APPROVE_CHOICES.map((choice) => (
                <SelectItem key={choice} value={String(choice)}>
                  {choiceLabel(choice)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardAction>
      </CardHeader>
    </Card>
  )
}

function EndGrantButton({ clientId }: { clientId: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  return (
    <Button
      variant="outline"
      size="xs"
      disabled={pending}
      onClick={async () => {
        setPending(true)
        await endClientGrant({ data: { clientId } })
        await router.invalidate({ filter: (match) => match.routeId === Route.id })
        setPending(false)
        toast.success("Auto-approve ended for this client")
      }}
    >
      End auto-approve
    </Button>
  )
}

function RevokeButton({ clientId, name }: { clientId: string; name: string | null }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="destructive" size="xs" />}>
        Revoke
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Revoke {name ?? "this client"}?</AlertDialogTitle>
          <AlertDialogDescription>
            Active tokens stop working immediately. Re-add the server in your client to authorize
            again.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={pending}
            onClick={async () => {
              setPending(true)
              await revokeClient({ data: { clientId } })
              setPending(false)
              toast.success("Client revoked")
              await router.invalidate({
                filter: (match) => match.routeId === Route.id || match.routeId === "/_app/",
              })
            }}
          >
            Revoke
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
