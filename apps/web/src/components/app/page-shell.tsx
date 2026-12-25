import type { ReactNode } from "react"

export const PAGE_WIDTH = {
  narrow: "max-w-4xl",
  default: "max-w-6xl",
  wide: "max-w-screen-2xl",
} as const

export type PageWidth = keyof typeof PAGE_WIDTH

export function PageShell({
  children,
  width = "default",
}: {
  children: ReactNode
  width?: PageWidth
}) {
  return (
    <div
      className={`mx-auto flex w-full flex-col gap-6 px-4 py-6 sm:px-6 lg:gap-8 lg:px-8 lg:py-8 ${PAGE_WIDTH[width]}`}
    >
      {children}
    </div>
  )
}
