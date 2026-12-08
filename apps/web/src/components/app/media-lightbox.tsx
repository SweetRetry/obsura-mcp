import "yet-another-react-lightbox/styles.css"

import Lightbox, { type GenericSlide, type Slide } from "yet-another-react-lightbox"
import Video from "yet-another-react-lightbox/plugins/video"
import Zoom from "yet-another-react-lightbox/plugins/zoom"

import type { PreviewMedia } from "./media-preview"

declare module "yet-another-react-lightbox" {
  interface SlideAudio extends GenericSlide {
    type: "audio"
    src: string
  }
  interface SlideTypes {
    audio: SlideAudio
  }
}

function slideOf({ url, mime, alt }: PreviewMedia): Slide {
  if (mime.startsWith("video/"))
    return {
      type: "video",
      sources: [{ src: url, type: mime }],
      controls: true,
      autoPlay: true,
      playsInline: true,
    }
  if (mime.startsWith("audio/")) return { type: "audio", src: url }
  return { src: url, alt }
}

export default function MediaLightbox({
  open,
  close,
  media,
  index,
  dialog,
}: {
  open: boolean
  close: () => void
  media: PreviewMedia[]
  index: number
  dialog: Element | null
}) {
  const single = media.length < 2
  return (
    <Lightbox
      open={open}
      close={close}
      slides={media.map(slideOf)}
      index={index}
      portal={dialog ? { root: dialog } : undefined}
      plugins={[Video, Zoom]}
      zoom={{ scrollToZoom: true, maxZoomPixelRatio: 3 }}
      carousel={{ finite: true }}
      controller={{ closeOnBackdropClick: true }}
      render={{
        slide: ({ slide, offset }) =>
          slide.type === "audio" ? (
            <audio src={slide.src} controls autoPlay={offset === 0}>
              <track kind="captions" />
            </audio>
          ) : undefined,
        ...(single && { buttonPrev: () => null, buttonNext: () => null }),
      }}
    />
  )
}
