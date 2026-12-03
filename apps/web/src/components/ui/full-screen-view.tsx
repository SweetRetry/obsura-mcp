import { Button } from "@workspace/ui/components/button"
import { XIcon } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { type ReactNode, useEffect, useId, useRef, useState } from "react"

import { EASE } from "@/lib/ease"

const MORPH = { duration: 0.3, ease: EASE }

/**
 * One item over the whole window: the children as a stage, and beside it the title, `meta`, the
 * close button and `aside`. On a wide screen the stage has a fixed height to fit its content in and
 * only the aside scrolls; on a narrow one everything scrolls as one column. Given the `layoutId` of
 * the element that opened it, the view grows out of that element and shrinks back into it. The
 * native dialog supplies the focus trap and the inert page behind. Escape is handled here, since a
 * browser closes a dialog outright on a second Escape and would skip the exit. Closing the dialog
 * after the exit hands focus back to what opened it; `onClosed` runs then.
 */
export function FullScreenView({
  layoutId,
  title,
  meta,
  aside,
  onClosed,
  children,
}: {
  layoutId?: string
  title: string
  meta?: ReactNode
  aside: ReactNode
  onClosed: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [open, setOpen] = useState(true)
  const close = () => setOpen(false)
  useEffect(() => dialog.current?.showModal(), [])

  return (
    <motion.dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="fixed inset-0 m-0 size-full max-h-none max-w-none overflow-hidden bg-transparent p-0 text-foreground backdrop:bg-transparent"
      closedby="none"
      onCancel={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        const viewerIsOpen = dialog.current?.querySelector(".yarl__portal")
        if (event.key === "Escape" && !viewerIsOpen) close()
      }}
      onClose={onClosed}
    >
      <AnimatePresence onExitComplete={() => dialog.current?.close()}>
        {open && (
          <motion.div
            layoutId={layoutId}
            className="size-full overflow-hidden bg-background"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={MORPH}
          >
            <motion.div
              layout="position"
              className="size-full overflow-y-auto lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:grid-rows-[auto_minmax(0,1fr)] lg:overflow-hidden"
              transition={MORPH}
            >
              <header className="sticky top-0 z-10 flex h-14 items-center gap-3 bg-sidebar px-6 lg:static lg:col-start-2">
                <h2 id={titleId} className="text-base font-semibold">
                  {title}
                </h2>
                {meta}
                <span className="flex-1" />
                <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={close}>
                  <XIcon />
                </Button>
              </header>
              <div className="p-6 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:min-h-0">
                {children}
              </div>
              <aside className="flex flex-col gap-8 bg-sidebar p-6 lg:col-start-2 lg:row-start-2 lg:overflow-y-auto">
                {aside}
              </aside>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.dialog>
  )
}
