import type { ReactNode } from "react"

/**
 * A figure whose content takes the largest box of the given ratio (width over height) that fits,
 * centered, with the caption right under it. On a wide screen it fits the grid cell or flex item it
 * fills; on a narrow one, the window. The caption's line is kept free while there is no caption.
 */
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
