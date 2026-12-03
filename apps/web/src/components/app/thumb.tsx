import { FilmIcon, ImageOffIcon, MusicIcon } from "lucide-react"

import { GenerationOverlay } from "@/components/ui/generation-overlay"

type Output = { url: string; mime: string }

export function Thumb({
  id,
  prompt,
  outputs,
  pending,
  className = "",
  zoomOnHover = false,
}: {
  id: string
  prompt: string
  outputs: Output[]
  pending: boolean
  className?: string
  zoomOnHover?: boolean
}) {
  const first = outputs[0]
  const count = outputs.length

  if (pending && !first) {
    return (
      <div className={`relative overflow-hidden rounded-lg bg-sidebar ${className}`}>
        <GenerationOverlay id={id} pending />
      </div>
    )
  }

  const isImage = Boolean(first?.mime.startsWith("image/"))
  const Icon = !first ? ImageOffIcon : first.mime.startsWith("video/") ? FilmIcon : MusicIcon

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden rounded-lg bg-sidebar text-subtle-foreground ${className}`}
    >
      {isImage && first ? (
        <img
          src={first.url}
          alt={prompt}
          loading="lazy"
          className={`size-full object-cover ${
            zoomOnHover ? "transition-transform duration-300 group-hover:scale-105" : ""
          }`}
        />
      ) : (
        <Icon className="size-1/3 max-w-7" aria-hidden="true" />
      )}
      {count > 1 && (
        <span className="pointer-events-none absolute right-1.5 bottom-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-xs font-medium text-foreground tabular-nums backdrop-blur-xs">
          {count}
        </span>
      )}
    </div>
  )
}
