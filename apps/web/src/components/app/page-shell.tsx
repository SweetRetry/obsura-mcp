import type { ReactNode } from "react"

export function PageShell({ children, narrow = false }: { children: ReactNode; narrow?: boolean }) {
  return (
    <div
      className={`mx-auto flex w-full flex-col gap-6 px-4 py-6 sm:px-6 lg:gap-8 lg:px-8 lg:py-8 ${narrow ? "max-w-4xl" : "max-w-6xl"}`}
    >
      {children}
    </div>
  )
}
