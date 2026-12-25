import { Link, useNavigate, useRouter, useRouterState } from "@tanstack/react-router"
import { Button } from "@workspace/ui/components/button"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@workspace/ui/components/sidebar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip"
import {
  BookOpenIcon,
  BoxesIcon,
  ImagesIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  PlugIcon,
  ScrollTextIcon,
} from "lucide-react"

import { Logo } from "@/components/app/logo"
import { authClient } from "@/lib/auth-client"

const NAV_GROUPS = [
  {
    label: "Activity",
    items: [
      { to: "/", label: "Overview", icon: LayoutDashboardIcon, exact: true },
      { to: "/assets", label: "Assets", icon: ImagesIcon, exact: false },
      { to: "/log", label: "Log", icon: ScrollTextIcon, exact: false },
    ],
  },
  {
    label: "MCP server",
    items: [
      { to: "/models", label: "Models", icon: BoxesIcon, exact: false },
      { to: "/skills", label: "Skills", icon: BookOpenIcon, exact: false },
      { to: "/connect", label: "Connect", icon: PlugIcon, exact: false },
    ],
  },
] as const

export function AppSidebar({ email }: { email: string }) {
  const path = useRouterState({ select: (state) => state.location.pathname })
  const navigate = useNavigate()
  const router = useRouter()
  const { setOpenMobile } = useSidebar()
  const initial = (email[0] ?? "A").toUpperCase()

  return (
    <Sidebar>
      <SidebarHeader className="px-3 pt-3.5 pb-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<Link to="/" onClick={() => setOpenMobile(false)} />}
            >
              <Logo className="size-7" />
              <span className="text-sm font-semibold tracking-tight text-foreground">Obsura</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="px-1.5 pt-2">
        {NAV_GROUPS.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const active = item.exact ? path === item.to : path.startsWith(item.to)
                  return (
                    <SidebarMenuItem key={item.to}>
                      <SidebarMenuButton
                        isActive={active}
                        render={<Link to={item.to} onClick={() => setOpenMobile(false)} />}
                      >
                        <item.icon />
                        <span>{item.label}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <div className="flex items-center gap-2.5">
          <div
            aria-hidden="true"
            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-foreground"
          >
            {initial}
          </div>
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{email}</span>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Sign out"
                  className="shrink-0"
                  onClick={async () => {
                    await authClient.signOut()
                    await router.invalidate({ filter: (match) => match.routeId === "/_app" })
                    await navigate({ to: "/sign-in" })
                  }}
                />
              }
            >
              <LogOutIcon />
            </TooltipTrigger>
            <TooltipContent side="right">Sign out</TooltipContent>
          </Tooltip>
        </div>
      </SidebarFooter>
    </Sidebar>
  )
}
