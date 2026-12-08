import { Spinner } from "@workspace/ui/components/spinner"

import type { State } from "@/lib/task-states"

export const STATE_LABEL: Record<State, string> = {
  queued: "Queued",
  running: "Running",
  confirming: "Confirming",
  succeeded: "Done",
  partial: "Partial",
  failed: "Failed",
}

const DOT: Record<State, string> = {
  queued: "bg-subtle-foreground",
  running: "bg-primary",
  confirming: "bg-warning",
  succeeded: "bg-success",
  partial: "bg-warning",
  failed: "bg-destructive",
}

const TONE: Record<State, string> = {
  queued: "text-muted-foreground",
  running: "text-primary",
  confirming: "text-warning",
  succeeded: "text-muted-foreground",
  partial: "text-warning",
  failed: "text-destructive",
}

export function TaskState({ state }: { state: State }) {
  const working = state === "running" || state === "confirming"
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap">
      {working ? (
        <span className={TONE[state]}>
          <Spinner className="size-3" />
        </span>
      ) : (
        <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${DOT[state]}`} />
      )}
      <span className={TONE[state]}>{STATE_LABEL[state]}</span>
    </span>
  )
}
