import { Link } from "@tanstack/react-router"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@workspace/ui/components/breadcrumb"
import { Separator } from "@workspace/ui/components/separator"
import { SidebarTrigger } from "@workspace/ui/components/sidebar"
import { Fragment, type ReactNode } from "react"

import { PAGE_WIDTH, type PageWidth } from "@/components/app/page-shell"

type Crumb = { label: string; to?: string }

export function PageHeader({
  crumbs,
  actions,
  width = "default",
}: {
  crumbs: Crumb[]
  actions?: ReactNode
  width?: PageWidth
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-background/85 backdrop-blur-md">
      <div
        className={`mx-auto flex h-14 w-full items-center gap-3 px-4 sm:px-6 lg:px-8 ${PAGE_WIDTH[width]}`}
      >
        <SidebarTrigger className="-ml-1.5" />
        <Separator
          orientation="vertical"
          className="data-vertical:h-4 data-vertical:self-auto md:hidden"
        />
        <Breadcrumb className="min-w-0 flex-1">
          <BreadcrumbList>
            {crumbs.map((crumb, index) => (
              <Fragment key={crumb.label}>
                {index > 0 && <BreadcrumbSeparator />}
                <BreadcrumbItem>
                  {crumb.to ? (
                    <BreadcrumbLink render={<Link to={crumb.to} />}>{crumb.label}</BreadcrumbLink>
                  ) : (
                    <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                  )}
                </BreadcrumbItem>
              </Fragment>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}
