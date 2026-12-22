export const ASPECT_RATIOS = [
  "1:1",
  "4:3",
  "3:4",
  "3:2",
  "2:3",
  "5:4",
  "4:5",
  "16:9",
  "9:16",
  "21:9",
] as const

export type AspectRatio = (typeof ASPECT_RATIOS)[number]

export type BannerRatio = "4:1" | "1:4" | "8:1" | "1:8"

export type Shape = AspectRatio | BannerRatio | "adaptive"

export const ratioOf = (shape: Shape | undefined): AspectRatio | undefined =>
  ASPECT_RATIOS.find((ratio) => ratio === shape)

export type Resolution = "1K" | "1.5K" | "2K" | "4K" | "8K" | "480p" | "720p" | "768p" | "1080p"

export type Quality = "low" | "medium" | "high" | "xhigh" | "max"

export type Complexity = "low" | "medium" | "high"

export type Format = "mp3" | "wav" | "mp4" | "mov"

export type MediaResolution = "auto" | "low" | "medium" | "high" | "ultra_high"

export type Params = {
  aspectRatio: Shape
  resolution: Resolution
  quality: Quality
  complexity: Complexity
  format: Format
  mediaResolution: MediaResolution
  count: number
  duration: number
  audio: boolean
  lastFrame: boolean
  watermark: boolean
  transparent: boolean
  webSearch: boolean
  layers: number
  textRecognition: boolean
}

export type ParamKey = keyof Params

export type ChoiceKey = { [K in ParamKey]: Params[K] extends string ? K : never }[ParamKey]

export type Choice<T extends string> = { options: readonly T[]; default: T }
export type Range = { min: number; max: number; step: number; default: number }
export type Toggle = { default: boolean }

type SpecOf<V> = [V] extends [boolean]
  ? Toggle
  : [V] extends [number]
    ? Range
    : [V] extends [string]
      ? Choice<V>
      : never

export type ParamSpec = { [K in ParamKey]?: SpecOf<Params[K]> }

type Widget = "choice" | "slider" | "number" | "toggle"

export const PARAMS: { [K in ParamKey]: { label: string; widget: Widget; unit?: string } } = {
  aspectRatio: { label: "Aspect ratio", widget: "choice" },
  resolution: { label: "Resolution", widget: "choice" },
  quality: { label: "Quality", widget: "choice" },
  complexity: { label: "Complexity", widget: "choice" },
  format: { label: "Format", widget: "choice" },
  mediaResolution: { label: "Media resolution", widget: "choice" },
  duration: { label: "Duration", widget: "slider", unit: "s" },
  count: { label: "Count", widget: "number" },
  layers: { label: "Layers", widget: "slider" },
  textRecognition: { label: "Text recognition", widget: "toggle" },
  transparent: { label: "Transparent", widget: "toggle" },
  webSearch: { label: "Web search", widget: "toggle" },
  audio: { label: "Audio", widget: "toggle" },
  lastFrame: { label: "Last frame image", widget: "toggle" },
  watermark: { label: "Watermark", widget: "toggle" },
}

export type Control = {
  [K in ParamKey]: { key: K; label: string; widget: Widget; unit?: string } & SpecOf<Params[K]>
}[ParamKey]

export function controlsOf(spec: ParamSpec): Control[] {
  return (Object.keys(PARAMS) as ParamKey[]).flatMap((key) => {
    const constraint = spec[key]
    return constraint ? [{ key, ...PARAMS[key], ...constraint } as Control] : []
  })
}

export function defaultsOf(spec: ParamSpec): Partial<Params> {
  return Object.fromEntries(
    (Object.keys(spec) as ParamKey[]).map((key) => [key, spec[key]!.default])
  ) as Partial<Params>
}
