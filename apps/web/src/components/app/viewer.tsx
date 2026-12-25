import { motion } from "motion/react"
import { type ReactNode, useEffect, useEffectEvent, useState } from "react"

import { useViewer } from "@/components/app/viewer-context"
import { FullScreenView } from "@/components/ui/full-screen-view"
import { EASE, MODAL_SPRING } from "@/lib/ease"

export function Viewer({
  id,
  title,
  meta,
  aside,
  onPreload,
  onGo,
  onClosed,
  children,
}: {
  id: string
  title: string
  meta?: ReactNode
  aside: ReactNode
  onPreload: (id: string) => Promise<unknown>
  onGo: (id: string) => void
  onClosed: () => void
  children: ReactNode
}) {
  const { ids, readOrigin } = useViewer()
  const [origin] = useState(readOrigin)
  const [direction, setDirection] = useState<-1 | 0 | 1>(0)
  const index = ids.indexOf(id)
  const prevId = index > 0 ? ids[index - 1] : undefined
  const nextId = index >= 0 ? ids[index + 1] : undefined

  const preload = useEffectEvent((neighbor: string) => void onPreload(neighbor).catch(() => {}))

  useEffect(() => {
    for (const neighbor of [nextId, prevId]) if (neighbor) preload(neighbor)
  }, [nextId, prevId])

  const goTo = (target: string, dir: -1 | 1) => {
    setDirection(dir)
    onGo(target)
  }

  return (
    <FullScreenView
      title={title}
      meta={meta}
      origin={origin}
      positionLabel={index >= 0 && ids.length > 1 ? `${index + 1} / ${ids.length}` : undefined}
      onPrev={prevId ? () => goTo(prevId, -1) : undefined}
      onNext={nextId ? () => goTo(nextId, 1) : undefined}
      aside={
        <motion.div
          key={id}
          className="flex flex-col gap-6"
          initial={direction === 0 ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: EASE }}
        >
          {aside}
        </motion.div>
      }
      onClosed={onClosed}
    >
      <motion.div
        key={id}
        className="flex h-full flex-col"
        initial={direction === 0 ? false : { opacity: 0, x: direction * 24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={MODAL_SPRING}
      >
        {children}
      </motion.div>
    </FullScreenView>
  )
}
