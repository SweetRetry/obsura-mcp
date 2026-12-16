import {
  type Capability,
  hasCapability,
  type MediaModality,
  type MediaModel,
  needsSourceOf,
  promptUseOf,
} from "./model"
import { defaultsOf, type ParamKey, type Params } from "./params"

export type ReferenceRole = "reference" | "first-frame" | "last-frame" | "mask" | "continue"

export type Reference = { role: ReferenceRole; url: string; mime: string }

const MEDIA = new Set<string>(["image", "video", "audio"] satisfies MediaModality[])

const ROLE_CAPABILITIES = {
  mask: "mask-edit",
  "first-frame": "first-frame",
  "last-frame": "first-last-frame",
  continue: "multi-turn",
} as const satisfies Record<Exclude<ReferenceRole, "reference">, Capability>

const GUIDE_CAPABILITIES: Capability[] = [
  "image-edit",
  "multi-reference",
  "layer-decomposition",
  "upscale",
  "svg",
  "video-to-image",
  "reference-to-video",
  "video-edit",
  "video-extend",
  "reference-to-audio",
]

export function rolesOf(model: MediaModel): ReferenceRole[] {
  const special = (Object.keys(ROLE_CAPABILITIES) as (keyof typeof ROLE_CAPABILITIES)[]).filter(
    (role) => hasCapability(model, ROLE_CAPABILITIES[role])
  )
  const guided = GUIDE_CAPABILITIES.some((capability) => hasCapability(model, capability))
  return guided ? ["reference", ...special] : special
}

export const mediaOf = (reference: Reference) => reference.mime.split("/")[0] as MediaModality

export type GenerationInput = {
  prompt: string
  references?: readonly Reference[]
  params?: Partial<Params>
}

export type ResolvedInput = {
  prompt: string
  references: readonly Reference[]
  params: Partial<Params>
  continuation?: string
}

export type Issue = { path: string; message: string }

export type Checked<T> = { ok: true; value: T } | { ok: false; issues: Issue[] }

function capabilitiesFor(model: MediaModel, reference: Reference, guides: number): Capability[] {
  if (reference.role !== "reference") return [ROLE_CAPABILITIES[reference.role]]
  if (model.modality === "audio") return ["reference-to-audio"]
  if (model.modality === "video") {
    return mediaOf(reference) === "video"
      ? ["reference-to-video", "video-edit", "video-extend"]
      : ["reference-to-video"]
  }
  if (mediaOf(reference) === "video") return ["video-to-image"]
  return guides > 1
    ? ["multi-reference"]
    : ["image-edit", "multi-reference", "layer-decomposition", "upscale", "svg"]
}

function referenceIssue(model: MediaModel, reference: Reference, guides: number): string | null {
  if (!MEDIA.has(reference.mime.split("/")[0] ?? ""))
    return `${reference.mime} is not image, video or audio`
  if (reference.role === "continue" && mediaOf(reference) !== model.modality)
    return `${model.name} can only continue ${model.modality} outputs`
  if (
    reference.role === "reference" &&
    model.referenceMedia &&
    !model.referenceMedia.includes(mediaOf(reference))
  )
    return `${model.name} only takes ${model.referenceMedia.join(" or ")} references`
  if (model.modality === "image" && mediaOf(reference) === "audio")
    return `${model.name} takes no audio references`
  const needs = capabilitiesFor(model, reference, guides)
  return needs.some((capability) => hasCapability(model, capability))
    ? null
    : `${model.name} does not support ${needs.join(" or ")}`
}

export function referenceMediaOf(model: MediaModel): MediaModality[] {
  if (!rolesOf(model).includes("reference")) return ["image"]
  return (["image", "video", "audio"] as const).filter(
    (media) => !referenceIssue(model, { role: "reference", url: "", mime: `${media}/*` }, 1)
  )
}

function checkParam(model: MediaModel, key: ParamKey, value: unknown): string | null {
  const spec = model.params[key]
  if (!spec) return `${model.name} has no ${key} control`
  if ("options" in spec) {
    return (spec.options as readonly unknown[]).includes(value)
      ? null
      : `must be one of ${spec.options.join(", ")}`
  }
  if ("min" in spec) {
    if (typeof value !== "number" || !Number.isFinite(value)) return "must be a number"
    if (value < spec.min || value > spec.max) return `must be between ${spec.min} and ${spec.max}`
    return (value - spec.min) % spec.step === 0 ? null : `must step by ${spec.step}`
  }
  return typeof value === "boolean" ? null : "must be true or false"
}

export function resolveInput(model: MediaModel, input: GenerationInput): Checked<ResolvedInput> {
  const issues: Issue[] = []
  const prompt = input.prompt.trim()
  const promptUse = promptUseOf(model)
  if (!prompt && promptUse === "required") issues.push({ path: "prompt", message: "is empty" })
  if (prompt && promptUse === "none")
    issues.push({ path: "prompt", message: `${model.name} takes no prompt` })

  const given = input.params ?? {}
  for (const key of Object.keys(given) as ParamKey[]) {
    if (given[key] === undefined) continue
    const message = checkParam(model, key, given[key])
    if (message) issues.push({ path: `params.${key}`, message })
  }

  const references = input.references ?? []
  const guides = references.filter((reference) => reference.role === "reference").length
  if (model.maxReferences !== undefined && references.length > model.maxReferences) {
    issues.push({ path: "references", message: `takes at most ${model.maxReferences}` })
  }
  references.forEach((reference, index) => {
    const message = referenceIssue(model, reference, guides)
    if (message) issues.push({ path: `references.${index}`, message })
  })
  const has = (role: Reference["role"]) => references.some((reference) => reference.role === role)
  if (references.filter((reference) => reference.role === "continue").length > 1) {
    issues.push({ path: "references", message: "takes at most one continue reference" })
  }
  if (has("last-frame") && !has("first-frame")) {
    issues.push({ path: "references", message: "a last frame needs a first frame" })
  }
  if (needsSourceOf(model) && !references.length) {
    issues.push({ path: "references", message: `${model.name} needs a reference to work on` })
  }
  if (model.framesAlone && (has("first-frame") || has("last-frame")) && has("reference")) {
    issues.push({
      path: "references",
      message: `${model.name} takes frames or references, not both`,
    })
  }

  if (issues.length) return { ok: false, issues }
  return {
    ok: true,
    value: { prompt, references, params: { ...defaultsOf(model.params), ...given } },
  }
}
