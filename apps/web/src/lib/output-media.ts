export const OUTPUT_MEDIA = ["image", "video", "audio"] as const

export const DELETE_LIMIT = 100

export type OutputMedia = (typeof OUTPUT_MEDIA)[number]

export const mediaOf = (mime: string) =>
  OUTPUT_MEDIA.find((media) => mime.startsWith(`${media}/`)) ?? null

const RATIO: Record<OutputMedia, number> = { image: 1, video: 16 / 9, audio: 16 / 9 }

export const ratioOf = (output: { mime: string; width?: number; height?: number }) =>
  output.width && output.height
    ? output.width / output.height
    : RATIO[mediaOf(output.mime) ?? "image"]

const OUTPUT_FILE = /\/([0-9a-f]{32}\.[a-z0-9]+)$/i

export function thumbSrc(url: string, width: 160 | 480 | 1024) {
  const path = url.split(/[?#]/)[0] ?? url
  const match = OUTPUT_FILE.exec(path)
  return match ? `/f/${match[1]}?w=${width}` : url
}
