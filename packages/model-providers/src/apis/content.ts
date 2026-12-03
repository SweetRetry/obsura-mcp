import { mediaOf, type Reference } from "../lib/input"

export function contentOf(reference: Reference) {
  const media = mediaOf(reference)
  const role =
    reference.role === "first-frame"
      ? "first_frame"
      : reference.role === "last-frame"
        ? "last_frame"
        : `reference_${media}`
  const key = `${media}_url`
  return { type: key, [key]: { url: reference.url }, role }
}
