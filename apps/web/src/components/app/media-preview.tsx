import { lazy, type ReactNode, Suspense, useState } from "react"

export type PreviewMedia = { url: string; mime: string; alt: string }

const loadLightbox = () => import("./media-lightbox")
const LazyLightbox = lazy(loadLightbox)

export function MediaPreview({
  media,
  index = 0,
  label = "View full size",
  children,
}: {
  media: PreviewMedia[]
  index?: number
  label?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [dialog, setDialog] = useState<Element | null>(null)
  const preload = () => {
    void loadLightbox()
  }
  return (
    <>
      <button
        type="button"
        aria-label={label}
        className="block size-full cursor-zoom-in rounded-lg"
        onPointerEnter={preload}
        onFocus={preload}
        onClick={(event) => {
          setDialog(event.currentTarget.closest("dialog"))
          setOpen(true)
        }}
      >
        {children}
      </button>
      {open && (
        <Suspense fallback={null}>
          <LazyLightbox
            open={open}
            close={() => setOpen(false)}
            media={media}
            index={index}
            dialog={dialog}
          />
        </Suspense>
      )}
    </>
  )
}
