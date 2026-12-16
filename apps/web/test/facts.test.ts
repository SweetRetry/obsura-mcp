import { describe, expect, test } from "vite-plus/test"

import { factsOf, mimeOf } from "../src/server/generation/facts"

function wavHeader(byteRate: number, dataBytes: number) {
  const bytes = new Uint8Array(44)
  const view = new DataView(bytes.buffer)
  bytes.set([0x52, 0x49, 0x46, 0x46], 0)
  view.setUint32(4, 36 + dataBytes, true)
  bytes.set([0x57, 0x41, 0x56, 0x45], 8)
  bytes.set([0x66, 0x6d, 0x74, 0x20], 12)
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 2, true)
  view.setUint32(24, 48_000, true)
  view.setUint32(28, byteRate, true)
  view.setUint16(32, 4, true)
  view.setUint16(34, 16, true)
  bytes.set([0x64, 0x61, 0x74, 0x61], 36)
  view.setUint32(40, dataBytes, true)
  return bytes
}

describe("audio detection and facts", () => {
  test("detects WAV and reads exact duration even from a leading chunk", () => {
    const header = wavHeader(192_000, 8_669_368)
    expect(mimeOf(header, "application/octet-stream")).toBe("audio/wav")
    expect(factsOf(header)).toEqual({ durationMs: 45_153 })
  })

  test("detects MP3 with ID3 tags or raw MPEG sync without confusing JPEG", () => {
    const id3 = Uint8Array.of(0x49, 0x44, 0x33, 0x03, 0x00)
    const frame = Uint8Array.of(0xff, 0xfb, 0x90, 0x00)
    const jpeg = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0)
    expect(mimeOf(id3, "application/octet-stream")).toBe("audio/mpeg")
    expect(mimeOf(frame, "application/octet-stream")).toBe("audio/mpeg")
    expect(mimeOf(jpeg, "application/octet-stream")).toBe("image/jpeg")
  })
})
