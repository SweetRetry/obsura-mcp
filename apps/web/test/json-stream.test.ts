import { describe, expect, test } from "vite-plus/test"

import { readJson, type Sink } from "../src/server/generation/json-stream"

const streamOf = (text: string, size: number) => {
  const bytes = new TextEncoder().encode(text)
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (let at = 0; at < bytes.length; at += size) controller.enqueue(bytes.slice(at, at + size))
      controller.close()
    },
  })
}

const base64Of = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))

const recorder = () => {
  const saved: Uint8Array[] = []
  const open = (): Sink<{ id: string }> => {
    const parts: number[] = []
    return {
      write: async (bytes) => void parts.push(...bytes),
      close: async () => {
        saved.push(Uint8Array.from(parts))
        return { id: `f${saved.length}` }
      },
      abort: async () => {},
    }
  }
  return { saved, open }
}

const image = Uint8Array.from({ length: 1000 }, (_, index) => (index * 37 + 11) % 256)
const small = Uint8Array.of(255, 216, 255)

const gemini = JSON.stringify({
  candidates: [
    {
      content: {
        parts: [
          { toolResponse: { data: "not media", note: 'a "quoted" \\ value' } },
          { inlineData: { mimeType: "image/png", data: base64Of(image) }, thought: true },
          { inlineData: { mimeType: "image/jpeg", data: base64Of(small) } },
        ],
      },
    },
  ],
  usageMetadata: { candidatesTokenCount: 1120 },
}).replace(`"${base64Of(small)}"`, `"${base64Of(small).replaceAll("/", "\\/")}"`)

describe("reading a provider answer as a stream", () => {
  test.each([1, 3, 7, 64, 100_000])(
    "saves every base64 field on a declared path, in %i-byte chunks, and keeps the rest",
    async (size) => {
      const { saved, open } = recorder()
      const read = await readJson(streamOf(gemini, size), [["inlineData", "data"]], open)
      expect(saved).toEqual([image, small])
      expect(read).toEqual({
        value: {
          candidates: [
            {
              content: {
                parts: [
                  { toolResponse: { data: "not media", note: 'a "quoted" \\ value' } },
                  { inlineData: { mimeType: "image/png", data: { id: "f1" } }, thought: true },
                  { inlineData: { mimeType: "image/jpeg", data: { id: "f2" } } },
                ],
              },
            },
          ],
          usageMetadata: { candidatesTokenCount: 1120 },
        },
      })
    }
  )

  test("matches a bare key anywhere, as OpenAI's b64_json", async () => {
    const { saved, open } = recorder()
    const body = JSON.stringify({
      data: [{ b64_json: base64Of(small) }, { url: "https://x/y.png" }],
    })
    expect(await readJson(streamOf(body, 5), [["b64_json"]], open)).toEqual({
      value: { data: [{ b64_json: { id: "f1" } }, { url: "https://x/y.png" }] },
    })
    expect(saved).toEqual([small])
  })

  test("streams Gemini interaction audio steps without touching text or thought signatures", async () => {
    const { saved, open } = recorder()
    const body = JSON.stringify({
      id: "v1_1",
      status: "completed",
      steps: [
        { type: "model_output", content: [{ type: "text", text: "# Plan" }] },
        { type: "thought", signature: "not-decoded" },
        {
          type: "model_output",
          content: [{ type: "audio", mime_type: "audio/mpeg", data: base64Of(image) }],
        },
      ],
    })
    expect(await readJson(streamOf(body, 19), [["steps", "content", "data"]], open)).toEqual({
      value: {
        id: "v1_1",
        status: "completed",
        steps: [
          { type: "model_output", content: [{ type: "text", text: "# Plan" }] },
          { type: "thought", signature: "not-decoded" },
          {
            type: "model_output",
            content: [{ type: "audio", mime_type: "audio/mpeg", data: { id: "f1" } }],
          },
        ],
      },
    })
    expect(saved).toEqual([image])
  })

  test("refuses an answer cut off mid-image, and reports one that is not JSON", async () => {
    const { open } = recorder()
    await expect(
      readJson(streamOf(gemini.slice(0, 300), 50), [["inlineData", "data"]], open)
    ).rejects.toThrow("mid-JSON")
    expect(await readJson(streamOf("<html>busy</html>", 4), [], open)).toEqual({
      unreadable: expect.stringContaining("JSON"),
    })
  })

  test("saves no file for an empty base64 field, so its url is used instead", async () => {
    const { saved, open } = recorder()
    const answer = '{"data":[{"b64_json":"","url":"https://cdn.example/a.png"}]}'
    const read = await readJson(streamOf(answer, 1), [["b64_json"]], open)
    expect(saved).toEqual([])
    expect(read).toEqual({
      value: { data: [{ b64_json: "", url: "https://cdn.example/a.png" }] },
    })
  })
})
