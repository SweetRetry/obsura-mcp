import type { Questions } from "@workspace/model-providers"

import { modelOf } from "@workspace/model-providers"

export const usd = (value: number | null | undefined) =>
  value === null || value === undefined
    ? "—"
    : value !== 0 && Math.abs(value) < 0.0001
      ? `$${+value.toPrecision(2)}`
      : `$${value.toFixed(value !== 0 && Math.abs(value) < 1 ? 4 : 2)}`

const cents = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })

export const spend = (value: number) => (value > 0 && value < 0.01 ? "<$0.01" : cents.format(value))

const LOCALE = "en-US"

const relative = new Intl.RelativeTimeFormat(LOCALE, { numeric: "auto" })
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 86_400_000],
  ["month", 30 * 86_400_000],
  ["week", 7 * 86_400_000],
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
]

export function ago(iso: string, now = Date.now()) {
  const ms = new Date(iso).getTime() - now
  for (const [unit, size] of STEPS)
    if (Math.abs(ms) >= size) return relative.format(Math.round(ms / size), unit)
  return "just now"
}

export const dateTime = (iso: string, timeZone?: string) =>
  new Date(iso).toLocaleString(LOCALE, { timeZone, timeZoneName: timeZone ? "short" : undefined })

export const runs = (n: number) => `${n} ${n === 1 ? "run" : "runs"}`

export const fileSize = (bytes: number) =>
  bytes < 1_000_000 ? `${Math.ceil(bytes / 1000)} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`

export const modelName = (id: string) => modelOf(id)?.name ?? id

export const titleOf = (task: { prompt: string; questions: Questions | null }) =>
  task.prompt || Object.values(task.questions ?? {})[0]?.instructions || ""
