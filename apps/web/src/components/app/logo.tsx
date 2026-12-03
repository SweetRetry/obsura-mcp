import { cn } from "@workspace/ui/lib/utils"

export function Logo({ className }: { className?: string }) {
  return <img src="/icon-192.png" alt="" className={cn("shrink-0 rounded-lg", className)} />
}
