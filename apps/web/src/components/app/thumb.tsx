import { FilmIcon, ImageIcon, ImageOffIcon, ListChecksIcon, MusicIcon } from "lucide-react"
import { useState } from "react"

import { GenerationOverlay } from "@/components/ui/generation-overlay"

type Output = { url: string; mime: string }

const OUTPUT_FILE = /\/([0-9a-f]{32}\.[a-z0-9]+)$/i

function thumbSrc(url: string, width: 160 | 480) {
  const path = url.split(/[?#]/)[0] ?? url
  const match = OUTPUT_FILE.exec(path)
  return match ? `/f/${match[1]}?w=${width}` : url
}

export function Thumb({
  id,
  prompt,
  outputs,
  pending,
  answered = false,
  className = "",
  zoomOnHover = false,
  thumbWidth = 480,
  eager = false,
}: {
  id: string
  prompt: string
  outputs: Output[]
  pending: boolean
  answered?: boolean
  className?: string
  zoomOnHover?: boolean
  thumbWidth?: 160 | 480
  eager?: boolean
}) {
  const [unshown, setUnshown] = useState(false)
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
  const Icon = answered
    ? ListChecksIcon
    : !first
      ? ImageOffIcon
      : isImage
        ? ImageIcon
        : first.mime.startsWith("video/")
          ? FilmIcon
          : MusicIcon

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden rounded-lg bg-sidebar text-subtle-foreground ${className}`}
    >
      {isImage && first && !unshown ? (
        <img
          src={thumbSrc(first.url, thumbWidth)}
          alt={prompt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onError={() => setUnshown(true)}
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
