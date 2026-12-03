import type { ReactNode } from "react"

export function FitFrame({
  ratio,
  caption,
  children,
}: {
  ratio: number
  caption?: ReactNode
  children: ReactNode
}) {
  return (
    <figure className="flex min-w-0 flex-col items-center justify-center gap-2 lg:[container-type:size] lg:min-h-0">
      <div
        className="min-h-0 max-w-full shrink-0"
        style={{ aspectRatio: ratio, width: `min(100cqw, (100cqh - 2.25rem) * ${ratio})` }}
      >
        {children}
      </div>
      <figcaption className="flex h-7 shrink-0 items-center gap-1">{caption}</figcaption>
    </figure>
  )
}
