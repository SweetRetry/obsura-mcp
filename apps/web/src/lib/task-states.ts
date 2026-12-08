export const TASK_STATES = [
  "queued",
  "running",
  "confirming",
  "succeeded",
  "partial",
  "failed",
] as const

export type State = (typeof TASK_STATES)[number]

const OPEN: ReadonlySet<State> = new Set(["queued", "running", "confirming"])

export const isOpen = (state: State) => OPEN.has(state)
