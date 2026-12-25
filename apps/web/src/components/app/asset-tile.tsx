import { FilmIcon, ImageOffIcon, MusicIcon, PlayIcon } from "lucide-react"
import { useInView } from "motion/react"
import { type ReactNode, useRef, useState } from "react"

import { ModelLabel } from "@/components/app/model-label"
import { seconds } from "@/components/app/output-view"
import { modelName } from "@/lib/format"
import { mediaOf, thumbSrc } from "@/lib/output-media"

type Asset = {
  model: string
  prompt: string
  output: { url: string; mime: string; durationMs?: number }
}

export function AssetTile({ asset, eager }: { asset: Asset; eager: boolean }) {
  const { model, prompt, output } = asset
  const media = mediaOf(output.mime)
  return (
    <>
      {media === "image" ? (
        <ImageTile url={output.url} alt={prompt} eager={eager} />
      ) : media === "video" ? (
        <VideoTile url={output.url} />
      ) : (
        <Placeholder>{media === "audio" ? <MusicIcon /> : <ImageOffIcon />}</Placeholder>
      )}
      {output.durationMs ? (
        <span className="pointer-events-none absolute top-2 right-2 inline-flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-xs font-medium text-foreground tabular-nums">
          {media === "video" && <PlayIcon className="size-3" aria-hidden="true" />}
          {seconds(output.durationMs)}
        </span>
      ) : null}
      <span
        className={`pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-linear-to-t from-background/90 to-transparent px-3 pt-10 pb-2.5 transition-opacity duration-200 ${
          media === "audio"
            ? ""
            : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
        }`}
      >
        <span className="truncate text-xs font-medium text-foreground">
          {prompt || modelName(model)}
        </span>
        <ModelLabel id={model} className="text-xs text-muted-foreground" />
      </span>
    </>
  )
}

function Placeholder({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-full items-center justify-center text-subtle-foreground [&_svg]:size-7"
    >
      {children}
    </span>
  )
}

function ImageTile({ url, alt, eager }: { url: string; alt: string; eager: boolean }) {
  const [unshown, setUnshown] = useState(false)
  if (unshown)
    return (
      <Placeholder>
        <ImageOffIcon />
      </Placeholder>
    )
  return (
    <img
      src={thumbSrc(url, 480)}
      srcSet={`${thumbSrc(url, 480)} 480w, ${thumbSrc(url, 1024)} 1024w`}
      sizes="(min-width: 640px) 24rem, 100vw"
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      onError={() => setUnshown(true)}
      className="size-full object-cover"
    />
  )
}

function VideoTile({ url }: { url: string }) {
  const frame = useRef<HTMLSpanElement>(null)
  const near = useInView(frame, { once: true, margin: "200px" })
  const [unshown, setUnshown] = useState(false)
  if (unshown)
    return (
      <Placeholder>
        <FilmIcon />
      </Placeholder>
    )
  return (
    <span ref={frame} className="block size-full">
      {near && (
        <video
          src={`${url}#t=0.1`}
          muted
          loop
          playsInline
          preload="metadata"
          tabIndex={-1}
          className="size-full object-cover"
          onError={() => setUnshown(true)}
          onPointerEnter={(event) => void event.currentTarget.play().catch(() => {})}
          onPointerLeave={(event) => event.currentTarget.pause()}
        >
          <track kind="captions" />
        </video>
      )}
    </span>
  )
}
