export type Sink<File> = {
  write(bytes: Uint8Array): Promise<void>
  close(): Promise<File>
  abort(): Promise<void>
}

type Frame = { array: boolean; key: string | null }

const QUOTE = 34
const BACKSLASH = 92
const SLASH = 47
const PAD = 61

const SEXTETS = new Int8Array(256).fill(-1)
for (const [index, char] of [
  ..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/",
].entries())
  SEXTETS[char.charCodeAt(0)] = index
SEXTETS["-".charCodeAt(0)] = 62
SEXTETS["_".charCodeAt(0)] = 63

class Base64Decoder {
  private bits = 0
  private count = 0
  private padded = false

  push(ascii: Uint8Array): Uint8Array {
    const out = new Uint8Array(Math.floor((this.count + ascii.length) / 4) * 3)
    let length = 0
    let { bits, count } = this
    for (let index = 0; index < ascii.length; index++) {
      const code = ascii[index]!
      if (code === PAD) {
        this.padded = true
        continue
      }
      const sextet = SEXTETS[code]!
      if (sextet < 0) throw new Error(`Not base64: byte ${code}`)
      if (this.padded) throw new Error("Base64 continues after its padding")
      bits = (bits << 6) | sextet
      if (++count === 4) {
        out[length++] = bits >> 16
        out[length++] = (bits >> 8) & 255
        out[length++] = bits & 255
        bits = 0
        count = 0
      }
    }
    this.bits = bits
    this.count = count
    return out.subarray(0, length)
  }

  end(): Uint8Array {
    const { bits, count } = this
    this.bits = 0
    this.count = 0
    this.padded = false
    if (count === 1) throw new Error("Base64 ends mid-byte")
    if (count === 2) return Uint8Array.of(bits >> 4)
    if (count === 3) return Uint8Array.of((bits >> 10) & 255, (bits >> 2) & 255)
    return new Uint8Array(0)
  }
}

const endsWith = (keys: readonly string[], path: readonly string[]) =>
  path.length <= keys.length &&
  path.every((key, index) => keys[keys.length - path.length + index] === key)

function joined(parts: Uint8Array[]): Uint8Array {
  const bytes = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of parts) {
    bytes.set(part, at)
    at += part.length
  }
  return bytes
}

export type ReadJson = { value: unknown } | { unreadable: string }

export async function readJson<File>(
  body: ReadableStream<Uint8Array>,
  base64Paths: readonly (readonly string[])[],
  open: () => Sink<File>
): Promise<ReadJson> {
  const encoder = new TextEncoder()
  const text = new TextDecoder()
  const skeleton: Uint8Array[] = []
  const stack: Frame[] = []
  let key: string | null = null
  let expectKey = false
  let state: "value" | "key" | "string" | "media" = "value"
  let escaped = false
  let keyBytes: number[] = []
  let sink: Sink<File> | null = null
  const decoder = new Base64Decoder()

  const takeKey = () => {
    const taken = key
    key = null
    return taken
  }
  const isMedia = () => {
    if (!base64Paths.length) return false
    const keys = stack.flatMap((frame) => (frame.key === null ? [] : [frame.key]))
    if (stack.at(-1)?.array === false && key !== null) keys.push(key)
    return base64Paths.some((path) => endsWith(keys, path))
  }

  const reader = body.getReader()
  try {
    for (;;) {
      const { done, value: chunk } = await reader.read()
      if (done) break
      let copyFrom = state === "media" ? -1 : 0
      let index = 0
      while (index < chunk.length) {
        if (state === "media") {
          if (escaped) {
            if (chunk[index] !== SLASH) throw new Error("Unexpected escape inside base64")
            escaped = false
            sink ??= open()
            await sink.write(decoder.push(Uint8Array.of(SLASH)))
            index++
            continue
          }
          const quote = chunk.indexOf(QUOTE, index)
          const end = quote < 0 ? chunk.length : quote
          const backslash = chunk.indexOf(BACKSLASH, index)
          const stop = backslash >= 0 && backslash < end ? backslash : end
          if (stop > index) {
            sink ??= open()
            await sink.write(decoder.push(chunk.subarray(index, stop)))
          }
          if (stop === chunk.length) break
          if (stop === backslash) {
            escaped = true
            index = stop + 1
            continue
          }
          await sink?.write(decoder.end())
          const file = sink ? await sink.close() : ""
          sink = null
          skeleton.push(encoder.encode(JSON.stringify(file)))
          state = "value"
          index = stop + 1
          copyFrom = index
          continue
        }
        const byte = chunk[index]!
        index++
        if (state === "string" || state === "key") {
          if (escaped) escaped = false
          else if (byte === BACKSLASH) escaped = true
          else if (byte === QUOTE) {
            if (state === "key") {
              key = text.decode(Uint8Array.from(keyBytes))
              keyBytes = []
              expectKey = false
            }
            state = "value"
            continue
          }
          if (state === "key") keyBytes.push(byte)
          continue
        }
        if (byte === 123 || byte === 91) {
          stack.push({ array: byte === 91, key: takeKey() })
          expectKey = byte === 123
        } else if (byte === 125 || byte === 93) {
          stack.pop()
          key = null
          expectKey = false
        } else if (byte === 44) {
          key = null
          expectKey = stack.at(-1)?.array === false
        } else if (byte === QUOTE) {
          if (expectKey) state = "key"
          else if (isMedia()) {
            skeleton.push(chunk.slice(copyFrom, index - 1))
            copyFrom = -1
            state = "media"
          } else state = "string"
        }
      }
      if (copyFrom >= 0) skeleton.push(chunk.slice(copyFrom))
    }
    if (state !== "value" || stack.length) throw new Error("The answer ended mid-JSON")
  } catch (error) {
    await sink?.abort()
    await reader.cancel().catch(() => {})
    throw error
  }
  try {
    return { value: JSON.parse(text.decode(joined(skeleton))) }
  } catch (error) {
    return { unreadable: String(error) }
  }
}

export async function boundedBytes(
  body: ReadableStream<Uint8Array>,
  limit: number
): Promise<Uint8Array> {
  const reader = body.getReader()
  const parts: Uint8Array[] = []
  let length = 0
  while (length < limit) {
    const { done, value } = await reader.read()
    if (done) return joined(parts)
    parts.push(value)
    length += value.length
  }
  await reader.cancel().catch(() => {})
  return joined(parts).subarray(0, limit)
}
