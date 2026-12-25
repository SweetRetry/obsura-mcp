import { Button } from "@workspace/ui/components/button"
import { DownloadIcon } from "lucide-react"

import { CopyButton } from "@/components/app/copy-button"
import { Markdown } from "@/components/app/markdown"
import { MediaPreview, type PreviewMedia } from "@/components/app/media-preview"
import { mediaOf } from "@/lib/output-media"

type Output = {
  url: string
  mime: string
  width?: number
  height?: number
  durationMs?: number
}

export const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`

export function OutputPlayer({
  output,
  alt,
  gallery = [{ url: output.url, mime: output.mime, alt }],
  priority = false,
}: {
  output: Output
  alt: string
  gallery?: PreviewMedia[]
  priority?: boolean
}) {
  const media = mediaOf(output.mime)
  if (media === "video")
    return (
      <video src={output.url} controls className="size-full rounded-lg bg-background">
        <track kind="captions" />
      </video>
    )
  if (media === "audio")
    return (
      <div className="flex size-full items-center rounded-lg border border-border/70 bg-card px-4">
        <audio src={output.url} controls className="w-full">
          <track kind="captions" />
        </audio>
      </div>
    )
  return (
    <MediaPreview media={gallery} index={gallery.findIndex((item) => item.url === output.url)}>
      <img
        src={output.url}
        alt={alt}
        decoding="async"
        fetchPriority={priority ? "high" : undefined}
        className="size-full rounded-lg object-contain"
      />
    </MediaPreview>
  )
}

export function OutputCaption({ output, position }: { output: Output; position?: number }) {
  const downloadLabel = position ? `Download output ${position}` : "Download"
  return (
    <>
      <span className="font-mono text-xs text-muted-foreground tabular-nums">
        {output.width && output.height ? `${output.width}×${output.height}` : null}
        {output.durationMs ? ` ${seconds(output.durationMs)}` : null}
      </span>
      <CopyButton
        text={output.url}
        label={position ? `Copy link to output ${position}` : "Copy link"}
      />
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={downloadLabel}
        render={<a href={`${output.url}?download`} download aria-label={downloadLabel} />}
        nativeButton={false}
      >
        <DownloadIcon />
      </Button>
    </>
  )
}

export function OutputNotes({ text, position }: { text: string; position?: number }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border/70 bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-medium text-muted-foreground">
          {position ? `Output ${position} notes` : "Output notes"}
        </h2>
        <CopyButton text={text} label={position ? `Copy output ${position} notes` : "Copy notes"} />
      </div>
      <Markdown text={text} />
    </section>
  )
}
