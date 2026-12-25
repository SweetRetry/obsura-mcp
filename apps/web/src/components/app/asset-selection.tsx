import { Button } from "@workspace/ui/components/button"
import { Trash2Icon, XIcon } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useEffect, useRef, useState } from "react"

import { DeleteAssets } from "@/components/app/asset-deletion"
import { EASE } from "@/lib/ease"

export function useSelection(ids: string[]) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const anchor = useRef<string | null>(null)
  const selected = ids.filter((id) => picked.has(id))
  const selecting = selected.length > 0

  const clear = () => setPicked(new Set())

  const toggle = (id: string, range: boolean) => {
    const to = ids.indexOf(id)
    const from = range && anchor.current ? ids.indexOf(anchor.current) : -1
    const touched = from < 0 ? [id] : ids.slice(Math.min(from, to), Math.max(from, to) + 1)
    const next = new Set(selected)
    for (const each of touched) {
      if (picked.has(id)) next.delete(each)
      else next.add(each)
    }
    anchor.current = id
    setPicked(next)
  }

  useEffect(() => {
    if (!selecting) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("[role=alertdialog], dialog[open]"))
        setPicked(new Set())
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [selecting])

  return { selected, selecting, toggle, clear, selectAll: () => setPicked(new Set(ids)) }
}

export function SelectionBar({
  selected,
  loaded,
  complete,
  onSelectAll,
  onClear,
}: {
  selected: string[]
  loaded: number
  complete: boolean
  onSelectAll: () => void
  onClear: () => void
}) {
  return (
    <AnimatePresence>
      {selected.length > 0 && (
        <motion.div
          className="pointer-events-none fixed inset-x-0 bottom-6 z-20 flex justify-center px-4"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.18, ease: EASE }}
        >
          <div
            role="toolbar"
            aria-label="Selected assets"
            className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-border bg-popover py-2 pr-2 pl-4 text-popover-foreground"
          >
            <span aria-live="polite" className="mr-2 text-sm font-medium tabular-nums">
              {selected.length} selected
            </span>
            {selected.length < loaded && (
              <Button variant="ghost" size="sm" onClick={onSelectAll}>
                {complete ? "Select all" : `Select loaded (${loaded})`}
              </Button>
            )}
            <DeleteAssets
              ids={selected}
              trigger={
                <Button variant="destructive" size="sm">
                  <Trash2Icon data-icon="inline-start" />
                  Delete
                </Button>
              }
            />
            <Button variant="ghost" size="icon-sm" aria-label="Clear selection" onClick={onClear}>
              <XIcon />
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
