import { useHydrated } from "@tanstack/react-router"

import { dateTime } from "@/lib/format"

export function LocalTime({ iso }: { iso: string }) {
  const hydrated = useHydrated()
  return <time dateTime={iso}>{dateTime(iso, hydrated ? undefined : "UTC")}</time>
}
