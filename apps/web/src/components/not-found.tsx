import { Link } from "@tanstack/react-router"
import { Button } from "@workspace/ui/components/button"

export function NotFound() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
      <span className="font-mono text-xs text-subtle-foreground">404</span>
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <Button size="sm" variant="outline" render={<Link to="/" />} nativeButton={false}>
        Back to Overview
      </Button>
    </main>
  )
}
