import { cn } from "@workspace/ui/lib/utils"

export function Logo({ className }: { className?: string }) {
  return <img src="/icon.svg" alt="" className={cn("shrink-0", className)} />
}
