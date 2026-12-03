import { createFileRoute, useHydrated } from "@tanstack/react-router"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Card, CardContent } from "@workspace/ui/components/card"
import { Spinner } from "@workspace/ui/components/spinner"
import { CircleAlertIcon } from "lucide-react"
import { useState } from "react"
import { z } from "zod"

import { Logo } from "@/components/app/logo"
import { authClient } from "@/lib/auth-client"

export const Route = createFileRoute("/sign-in")({
  validateSearch: z.object({ error: z.string().optional() }),
  head: () => ({ meta: [{ title: "Sign in" }] }),
  component: SignIn,
})

function SignIn() {
  const { error: refused } = Route.useSearch()
  const [error, setError] = useState<string | null>(
    refused ? "This Google account is not authorized." : null
  )
  const [pending, setPending] = useState(false)
  const ready = useHydrated()

  async function signIn() {
    if (!ready || pending) return
    setPending(true)
    setError(null)
    const result = await authClient.signIn.social({
      provider: "google",
      callbackURL: "/",
      errorCallbackURL: "/sign-in",
    })
    if (result.error) {
      setPending(false)
      setError(result.error.message ?? "Sign-in failed.")
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-sidebar p-6">
      <Card className="w-full max-w-sm">
        <CardContent className="flex flex-col gap-6 p-6">
          <div className="flex flex-col items-center gap-3 pt-2 text-center">
            <Logo className="size-14" />
            <div className="flex flex-col gap-1">
              <h1 className="text-xl font-semibold tracking-tight text-foreground">Obsura</h1>
              <p className="text-xs text-muted-foreground">Admin console</p>
            </div>
          </div>

          {error && (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <Button size="lg" className="w-full" onClick={signIn} disabled={pending}>
            {pending && <Spinner data-icon="inline-start" />}
            Continue with Google
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}
