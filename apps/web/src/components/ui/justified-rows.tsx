import type { ReactNode } from "react"

const MIN_RATIO = 0.6
const MAX_RATIO = 2.4

export function JustifiedRows({ children }: { children: ReactNode }) {
  return (
    <ul className="flex flex-wrap gap-2 [--row:9rem] after:grow-[999] after:content-[''] sm:gap-3 sm:[--row:12rem]">
      {children}
    </ul>
  )
}

export function JustifiedItem({ ratio, children }: { ratio: number; children: ReactNode }) {
  const shown = Math.min(Math.max(ratio, MIN_RATIO), MAX_RATIO)
  return (
    <li
      className="min-w-0"
      style={{ aspectRatio: shown, flexGrow: shown, flexBasis: `calc(var(--row) * ${shown})` }}
    >
      {children}
    </li>
  )
}
