import { createFileRoute, Outlet, redirect } from "@tanstack/react-router"
import { SidebarInset, SidebarProvider } from "@workspace/ui/components/sidebar"
import { TooltipProvider } from "@workspace/ui/components/tooltip"

import { AppSidebar } from "@/components/app/app-sidebar"
import { currentUser } from "@/server/auth/session.functions"

export const Route = createFileRoute("/_app")({
  loader: async () => {
    const user = await currentUser()
    if (!user) throw redirect({ to: "/sign-in" })
    return { user }
  },
  staleTime: Infinity,
  component: AppLayout,
})

function AppLayout() {
  const { user } = Route.useLoaderData()
  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar email={user.email} />
        <SidebarInset className="min-w-0">
          <Outlet />
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}
