import { waitUntil } from "cloudflare:workers"

export function edgeCache(): Cache | undefined {
  if (typeof caches === "undefined") return undefined
  return (caches as unknown as { default?: Cache }).default
}

export function runInBackground(promise: Promise<unknown>) {
  try {
    waitUntil(promise.catch(() => {}))
  } catch {
    void promise.catch(() => {})
  }
}
