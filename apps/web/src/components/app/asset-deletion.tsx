import { useRouter } from "@tanstack/react-router"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/ui/components/alert-dialog"
import { Spinner } from "@workspace/ui/components/spinner"
import {
  createContext,
  type ReactElement,
  type ReactNode,
  useContext,
  useState,
  useTransition,
} from "react"
import { toast } from "sonner"

import { DELETE_LIMIT } from "@/lib/output-media"
import { deleteAssets } from "@/server/assets.functions"

type AssetDeletion = {
  deleted: ReadonlySet<string>
  remove: (ids: string[]) => Promise<void>
}

const AssetDeletionContext = createContext<AssetDeletion>({
  deleted: new Set(),
  remove: async () => {},
})

export const useDeletedAssets = () => useContext(AssetDeletionContext).deleted

export function AssetDeletionProvider({ children }: { children: ReactNode }) {
  const [deleted, setDeleted] = useState<ReadonlySet<string>>(new Set())

  const remove = async (ids: string[]) => {
    for (let at = 0; at < ids.length; at += DELETE_LIMIT) {
      const batch = ids.slice(at, at + DELETE_LIMIT)
      await deleteAssets({ data: { ids: batch } })
      setDeleted((prev) => new Set([...prev, ...batch]))
    }
  }

  return (
    <AssetDeletionContext.Provider value={{ deleted, remove }}>
      {children}
    </AssetDeletionContext.Provider>
  )
}

export function DeleteAssets({
  ids,
  trigger,
  onDeleted,
}: {
  ids: string[]
  trigger: ReactElement
  onDeleted?: () => Promise<void>
}) {
  const { remove } = useContext(AssetDeletionContext)
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [deleting, startDeleting] = useTransition()
  const one = ids.length === 1

  const confirm = () =>
    startDeleting(async () => {
      try {
        await remove(ids)
        toast.success(one ? "Asset deleted" : `${ids.length} assets deleted`)
        await onDeleted?.()
      } catch {
        toast.error("Couldn't delete everything. Try again.")
      }
      setOpen(false)
      await router.invalidate()
    })

  return (
    <AlertDialog open={open} onOpenChange={(next) => !deleting && setOpen(next)}>
      <AlertDialogTrigger render={trigger} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {one ? "Delete this asset?" : `Delete ${ids.length} assets?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {one ? "The file is" : "The files are"} deleted for good. Public links stop working once
            cached copies expire. The log keeps the prompt and cost.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={deleting} onClick={confirm}>
            {deleting && <Spinner data-icon="inline-start" />}
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
