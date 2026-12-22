export type Facts = { width?: number; height?: number; durationMs?: number }

const u16 = (b: Uint8Array, at: number) => (b[at]! << 8) | b[at + 1]!
const u32 = (b: Uint8Array, at: number) =>
  ((b[at]! << 24) >>> 0) + (b[at + 1]! << 16) + u16(b, at + 2)
const le16 = (b: Uint8Array, at: number) => b[at]! | (b[at + 1]! << 8)
const le24 = (b: Uint8Array, at: number) => le16(b, at) | (b[at + 2]! << 16)
const le32 = (b: Uint8Array, at: number) =>
  (b[at]! | (b[at + 1]! << 8) | (b[at + 2]! << 16) | (b[at + 3]! << 24)) >>> 0
const ascii = (b: Uint8Array, at: number, length: number) =>
  String.fromCharCode(...b.subarray(at, at + length))

function png(b: Uint8Array): Facts | null {
  if (ascii(b, 1, 3) !== "PNG" || ascii(b, 12, 4) !== "IHDR") return null
  return { width: u32(b, 16), height: u32(b, 20) }
}

function jpeg(b: Uint8Array): Facts | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null
  let at = 2
  while (at + 9 < b.length) {
    if (b[at] !== 0xff) return null
    const marker = b[at + 1]!
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
      return { height: u16(b, at + 5), width: u16(b, at + 7) }
    at += 2 + u16(b, at + 2)
  }
  return null
}

function webp(b: Uint8Array): Facts | null {
  if (ascii(b, 0, 4) !== "RIFF" || ascii(b, 8, 4) !== "WEBP") return null
  const chunk = ascii(b, 12, 4)
  if (chunk === "VP8X") return { width: le24(b, 24) + 1, height: le24(b, 27) + 1 }
  if (chunk === "VP8L") {
    const bits = b[21]! | (b[22]! << 8) | (b[23]! << 16) | (b[24]! << 24)
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
  }
  if (chunk === "VP8 ") return { width: le16(b, 26) & 0x3fff, height: le16(b, 28) & 0x3fff }
  return null
}

function* boxes(b: Uint8Array, type: string) {
  const [c0, c1, c2, c3] = [...type].map((char) => char.charCodeAt(0))
  for (let at = 4; at + 4 <= b.length; at++)
    if (b[at] === c0 && b[at + 1] === c1 && b[at + 2] === c2 && b[at + 3] === c3) {
      const size = u32(b, at - 4)
      if (size >= 8 && at - 4 + size <= b.length) yield [at - 4, size] as const
    }
}

function mp4(b: Uint8Array): Facts | null {
  if (ascii(b, 4, 4) !== "ftyp") return null
  const facts: Facts = {}
  for (const [at] of boxes(b, "mvhd")) {
    const v1 = b[at + 8] === 1
    const scale = u32(b, at + (v1 ? 28 : 20))
    const duration = v1 ? u32(b, at + 36) : u32(b, at + 24)
    if (scale) facts.durationMs = Math.round((duration / scale) * 1000)
    break
  }
  for (const [at, size] of boxes(b, "tkhd")) {
    const width = u32(b, at + size - 8) >>> 16
    const height = u32(b, at + size - 4) >>> 16
    if (width && height) return { ...facts, width, height }
  }
  return facts
}

function svg(b: Uint8Array): Facts | null {
  const root = new TextDecoder().decode(b.subarray(0, 4096)).match(/<svg\b[^>]*>/)?.[0]
  if (!root) return null
  const size = (name: string) =>
    Number(root.match(new RegExp(`\\s${name}="(\\d+(?:\\.\\d+)?)"`))?.[1]) || undefined
  return { width: size("width"), height: size("height") }
}

function wav(b: Uint8Array): Facts | null {
  if (b.length < 12 || ascii(b, 0, 4) !== "RIFF" || ascii(b, 8, 4) !== "WAVE") return null
  let byteRate = 0
  let dataBytes = 0
  let at = 12
  while (at + 8 <= b.length) {
    const chunk = ascii(b, at, 4)
    const size = le32(b, at + 4)
    if (chunk === "fmt " && size >= 16 && at + 20 <= b.length) byteRate = le32(b, at + 16)
    if (chunk === "data") {
      dataBytes = size
      break
    }
    const step = size + (size & 1)
    if (at + 8 + step > b.length) break
    at += 8 + step
  }
  if (byteRate && dataBytes && dataBytes !== 0xffffffff)
    return { durationMs: Math.round((dataBytes / byteRate) * 1000) }
  return {}
}

function mp3(b: Uint8Array): boolean {
  if (b.length >= 3 && ascii(b, 0, 3) === "ID3") return true
  return (
    b.length >= 2 &&
    b[0] === 0xff &&
    (b[1]! & 0xe0) === 0xe0 &&
    (b[1]! & 0x18) !== 0x08 &&
    (b[1]! & 0x06) !== 0
  )
}

export function factsOf(bytes: Uint8Array): Facts {
  return png(bytes) ?? jpeg(bytes) ?? webp(bytes) ?? wav(bytes) ?? mp4(bytes) ?? svg(bytes) ?? {}
}

export function mimeOf(bytes: Uint8Array, fallback: string) {
  if (png(bytes)) return "image/png"
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg"
  if (ascii(bytes, 8, 4) === "WEBP") return "image/webp"
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WAVE") return "audio/wav"
  if (ascii(bytes, 4, 4) === "ftyp")
    return ascii(bytes, 8, 4) === "qt  " ? "video/quicktime" : "video/mp4"
  if (svg(bytes)) return "image/svg+xml"
  if (mp3(bytes)) return "audio/mpeg"
  return fallback
}
