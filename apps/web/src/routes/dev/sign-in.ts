import { createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/dev/sign-in")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (import.meta.env.DEV) {
          const { devSignIn } = await import("@/server/auth/dev-sign-in.server")
          return devSignIn(new URL(request.url).searchParams.get("to") ?? "/")
        }
        return new Response("Not found", { status: 404 })
      },
    },
  },
})
