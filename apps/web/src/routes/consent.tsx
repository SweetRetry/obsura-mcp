import { createFileRoute } from "@tanstack/react-router"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@workspace/ui/components/card"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { Spinner } from "@workspace/ui/components/spinner"
import { CircleAlertIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { z } from "zod"

import { Logo } from "@/components/app/logo"
import { authClient } from "@/lib/auth-client"

export const Route = createFileRoute("/consent")({
  validateSearch: z.object({
    client_id: z.string().catch(""),
    scope: z.string().optional(),
    redirect_uri: z.string().optional(),
  }),
  head: () => ({ meta: [{ title: "Authorize client" }] }),
  component: Consent,
})

const hostOf = (uri?: string) => {
  try {
    return uri ? new URL(uri).host : null
  } catch {
    return null
  }
}

function Consent() {
  const search = Route.useSearch()
  const scopes = (search.scope ?? "").split(" ").filter(Boolean)
  const [name, setName] = useState<string | null | undefined>(undefined)
  const [pending, setPending] = useState<"allow" | "deny" | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void authClient.oauth2
      .publicClient({ query: { client_id: search.client_id } })
      .then((result) =>
        setName((result.data as { client_name?: string } | null)?.client_name ?? null)
      )
  }, [search.client_id])

  async function answer(accept: boolean) {
    setPending(accept ? "allow" : "deny")
    const result = await authClient.oauth2.consent({ accept })
    if (result.error) {
      setPending(null)
      setError(result.error.message ?? "Authorization failed.")
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-sidebar p-6">
      <Card className="w-full max-w-md">
        <CardHeader className="gap-3">
          <Logo className="size-8" />
          <CardTitle>
            {name === undefined ? (
              <Skeleton className="h-5 w-48" />
            ) : (
              `Authorize ${name ?? "client"}`
            )}
          </CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-5">
          <ul className="flex flex-col gap-1.5 text-sm text-muted-foreground">
            <li>Generate images, video, and audio billed to your providers.</li>
            <li>Read generation history and cost reports.</li>
          </ul>

          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg border border-border/70 bg-background/60 p-3 text-xs">
            <dt className="text-muted-foreground">Callback</dt>
            <dd className="truncate text-right font-mono text-foreground">
              {hostOf(search.redirect_uri) ?? "unknown"}
            </dd>
            <dt className="text-muted-foreground">Scopes</dt>
            <dd className="flex flex-wrap justify-end gap-1">
              {scopes.length ? (
                scopes.map((scope) => (
                  <Badge key={scope} variant="outline">
                    {scope}
                  </Badge>
                ))
              ) : (
                <Badge variant="outline">default</Badge>
              )}
            </dd>
          </dl>

          {error && (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </CardContent>

        <CardFooter className="justify-end gap-2">
          <Button variant="secondary" onClick={() => answer(false)} disabled={pending !== null}>
            {pending === "deny" && <Spinner data-icon="inline-start" />}
            Deny
          </Button>
          <Button onClick={() => answer(true)} disabled={pending !== null}>
            {pending === "allow" && <Spinner data-icon="inline-start" />}
            Allow
          </Button>
        </CardFooter>
      </Card>
    </main>
  )
}
