import { Button } from "@workspace/ui/components/button"
import { CheckIcon, CopyIcon } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useState } from "react"
import { toast } from "sonner"

export function CopyButton({
  text,
  label = "Copy",
  size = "icon-sm",
}: {
  text: string
  label?: string
  size?: "icon-sm" | "icon"
}) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      variant="ghost"
      size={size}
      aria-label={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        } catch {
          toast.error("Clipboard unavailable.")
        }
      }}
    >
      <AnimatePresence mode="wait" initial={false}>
        {copied ? (
          <motion.span
            key="check"
            className="inline-flex text-success"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={{ duration: 0.14 }}
          >
            <CheckIcon />
          </motion.span>
        ) : (
          <motion.span
            key="copy"
            className="inline-flex"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={{ duration: 0.14 }}
          >
            <CopyIcon />
          </motion.span>
        )}
      </AnimatePresence>
    </Button>
  )
}
