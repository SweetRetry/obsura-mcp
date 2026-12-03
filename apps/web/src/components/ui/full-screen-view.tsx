import { useHydrated } from "@tanstack/react-router"
import { Button } from "@workspace/ui/components/button"
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { type ReactNode, useEffect, useId, useRef, useState } from "react"
import { createPortal } from "react-dom"

import type { LaunchOrigin } from "@/components/app/task-list-context"
import { EASE, MODAL_SPRING } from "@/lib/ease"

const BACKDROP_TRANSITION = { duration: 0.2, ease: EASE }
const EXIT_TRANSITION = { duration: 0.17, ease: EASE }
const RAIL_TRANSITION = { duration: 0.24, delay: 0.045, ease: EASE }

export function FullScreenView({
  title,
  meta,
  aside,
  origin = { dx: 0, dy: 12 },
  onClosed,
  onPrev,
  onNext,
  positionLabel,
  children,
}: {
  title: string
  meta?: ReactNode
  aside: ReactNode
  origin?: LaunchOrigin
  onClosed: () => void
  onPrev?: () => void
  onNext?: () => void
  positionLabel?: string
  children: ReactNode
}) {
  const titleId = useId()
  const hydrated = useHydrated()
  const reducedMotion = useReducedMotion()
  const [open, setOpen] = useState(true)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const restoreFocusRef = useRef<HTMLElement | null>(null)
  const close = () => setOpen(false)

  useEffect(() => {
    restoreFocusRef.current = document.activeElement as HTMLElement | null
    const raf = window.requestAnimationFrame(() => closeButtonRef.current?.focus())
    return () => {
      window.cancelAnimationFrame(raf)
      restoreFocusRef.current?.focus()
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!open) return
      const viewerIsOpen = Boolean(document.querySelector(".yarl__portal"))
      if (viewerIsOpen) return
      if (event.key === "Escape") {
        event.preventDefault()
        close()
        return
      }
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return
      if (event.key === "ArrowLeft" && onPrev) {
        event.preventDefault()
        onPrev()
      } else if (event.key === "ArrowRight" && onNext) {
        event.preventDefault()
        onNext()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open, onPrev, onNext])

  if (!hydrated) return null

  return createPortal(
    <AnimatePresence onExitComplete={onClosed}>
      {open && (
        <dialog
          open
          aria-modal="true"
          aria-labelledby={titleId}
          className="fixed inset-0 z-40 m-0 flex size-full max-h-none max-w-none items-center justify-center overscroll-contain border-0 bg-transparent p-0 text-foreground sm:p-4 lg:p-6"
        >
          <motion.div
            aria-hidden="true"
            className="absolute inset-0 bg-black/75 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reducedMotion ? { duration: 0.08 } : BACKDROP_TRANSITION}
            onClick={close}
          />

          <motion.div
            className="relative z-10 flex size-full max-w-[1520px] flex-col overflow-hidden bg-background shadow-2xl sm:rounded-2xl sm:border sm:border-border/80"
            initial={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.945, x: origin.dx, y: origin.dy }
            }
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, x: 0, y: 0 }}
            exit={
              reducedMotion
                ? { opacity: 0, transition: { duration: 0.08 } }
                : {
                    opacity: 0,
                    scale: 0.96,
                    x: origin.dx * 0.55,
                    y: origin.dy * 0.55,
                    transition: EXIT_TRANSITION,
                  }
            }
            transition={reducedMotion ? { duration: 0.08 } : MODAL_SPRING}
          >
            <div className="size-full overflow-y-auto overscroll-contain lg:grid lg:grid-cols-[minmax(0,1fr)_22.5rem] lg:grid-rows-[auto_minmax(0,1fr)] lg:overflow-hidden xl:grid-cols-[minmax(0,1fr)_24.5rem]">
              <header className="sticky top-0 z-10 flex h-13 shrink-0 items-center gap-2.5 border-b border-border/70 bg-card/95 px-4 backdrop-blur-md sm:px-5 lg:static lg:col-start-2 lg:border-l">
                <h1 id={titleId} className="sr-only">
                  {title}
                </h1>
                {meta}
                {positionLabel && (
                  <span className="text-xs text-subtle-foreground tabular-nums">
                    {positionLabel}
                  </span>
                )}
                <span className="flex-1" />
                {(onPrev || onNext) && (
                  <div className="flex items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Previous generation"
                      disabled={!onPrev}
                      onClick={onPrev}
                    >
                      <ChevronLeftIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Next generation"
                      disabled={!onNext}
                      onClick={onNext}
                    >
                      <ChevronRightIcon />
                    </Button>
                  </div>
                )}
                <Button
                  ref={closeButtonRef}
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Close"
                  onClick={close}
                >
                  <XIcon />
                </Button>
              </header>

              <div className="flex flex-col bg-sidebar p-4 sm:p-6 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:min-h-0 lg:p-8">
                {children}
              </div>

              <motion.aside
                className="flex flex-col gap-6 bg-card p-5 lg:col-start-2 lg:row-start-2 lg:overflow-y-auto lg:border-l lg:border-border/70"
                initial={reducedMotion ? false : { opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={reducedMotion ? { duration: 0 } : RAIL_TRANSITION}
              >
                {aside}
              </motion.aside>
            </div>
          </motion.div>
        </dialog>
      )}
    </AnimatePresence>,
    document.body
  )
}
