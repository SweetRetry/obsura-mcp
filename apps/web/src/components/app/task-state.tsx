import type { TASK_STATES } from "@db/schema"
import { Spinner } from "@workspace/ui/components/spinner"

export const STATES = [
  "queued",
  "running",
  "confirming",
  "succeeded",
  "partial",
  "failed",
] as const satisfies typeof TASK_STATES
export type State = (typeof STATES)[number]

export const isOpen = (state: string) =>
  state === "queued" || state === "running" || state === "confirming"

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

export function TaskState({ state }: { state: string }) {
  const known = state as State
  const working = known === "running" || known === "confirming"
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap">
      {working ? (
        <span className={TONE[known] ?? "text-muted-foreground"}>
          <Spinner className="size-3" />
        </span>
      ) : (
        <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${DOT[known] ?? ""}`} />
      )}
      <span className={TONE[known] ?? "text-muted-foreground"}>{STATE_LABEL[known] ?? state}</span>
    </span>
  )
}
