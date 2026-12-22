import { answersFit, type Questions, questionsSchema } from "./decision"
import {
  type Capability,
  hasCapability,
  type MediaModality,
  type Model,
  sourceOf,
  type ReferenceMedia,
  promptUseOf,
} from "./model"
import { defaultsOf, type ParamKey, type Params } from "./params"

export type ReferenceRole = "reference" | "first-frame" | "last-frame" | "mask" | "continue"

export type Reference = { role: ReferenceRole; url: string; mime: string }

const MEDIA = new Set<string>(["image", "video", "audio"] satisfies MediaModality[])

const ROLE_CAPABILITIES: Record<Exclude<ReferenceRole, "reference">, Capability[]> = {
  mask: ["mask-edit"],
  "first-frame": ["first-frame"],
  "last-frame": ["last-frame", "first-last-frame"],
  continue: ["multi-turn", "draft-to-final"],
}

const SINGLE_ROLES = ["first-frame", "last-frame", "continue"] as const satisfies ReferenceRole[]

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

export function rolesOf(model: Model): ReferenceRole[] {
  if (model.referenceMimes) return ["reference"]
  const special = (Object.keys(ROLE_CAPABILITIES) as (keyof typeof ROLE_CAPABILITIES)[]).filter(
    (role) => ROLE_CAPABILITIES[role].some((capability) => hasCapability(model, capability))
  )
  const guided = GUIDE_CAPABILITIES.some((capability) => hasCapability(model, capability))
  return guided ? ["reference", ...special] : special
}

export const mediaOf = (reference: Pick<Reference, "mime">): ReferenceMedia =>
  reference.mime === "application/pdf"
    ? "document"
    : (reference.mime.split("/")[0] as MediaModality)

export type GenerationInput = {
  prompt: string
  references?: readonly Reference[]
  params?: Partial<Params>
  questions?: unknown
}

export type ResolvedInput = {
  prompt: string
  references: readonly Reference[]
  params: Partial<Params>
  continuation?: string
  questions?: Questions
}

export type Issue = { path: string; message: string }

export type Checked<T> = { ok: true; value: T } | { ok: false; issues: Issue[] }

function capabilitiesFor(model: Model, reference: Reference, guides: number): Capability[] {
  if (reference.role !== "reference") return ROLE_CAPABILITIES[reference.role]
  if (model.modality === "audio") return ["reference-to-audio"]
  if (model.modality === "video") {
    return mediaOf(reference) === "video"
      ? ["reference-to-video", "video-edit", "video-extend"]
      : ["reference-to-video", "video-edit"]
  }
  if (mediaOf(reference) === "video") return ["video-to-image"]
  return guides > 1
    ? ["multi-reference"]
    : ["image-edit", "multi-reference", "layer-decomposition", "upscale", "svg"]
}

function referenceIssue(model: Model, reference: Reference, guides: number): string | null {
  if (model.referenceMimes) {
    if (reference.role !== "reference") return `${model.name} takes only plain references`
    return model.referenceMimes.includes(reference.mime)
      ? null
      : `${model.name} cannot read ${reference.mime}`
  }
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

export function referenceMediaOf(model: Model): ReferenceMedia[] {
  if (model.referenceMimes)
    return [...new Set(model.referenceMimes.map((mime) => mediaOf({ mime })))]
  const roles = rolesOf(model)
  if (!roles.includes("reference"))
    return roles.includes("continue") && model.modality !== "decision"
      ? [model.modality]
      : ["image"]
  return (["image", "video", "audio"] as const).filter(
    (media) => !referenceIssue(model, { role: "reference", url: "", mime: `${media}/*` }, 1)
  )
}

function checkParam(model: Model, key: ParamKey, value: unknown): string | null {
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

const namesMidjourneyVersion = /(?:^|\s)--(?:v|version|niji)\b/

export function resolveInput(model: Model, input: GenerationInput): Checked<ResolvedInput> {
  const issues: Issue[] = []
  const prompt = input.prompt.trim()
  const promptUse = promptUseOf(model)
  if (!prompt && promptUse === "required") issues.push({ path: "prompt", message: "is empty" })
  if (prompt && promptUse === "none")
    issues.push({ path: "prompt", message: `${model.name} takes no prompt` })
  if (model.api === "midjourney" && namesMidjourneyVersion.test(prompt))
    issues.push({
      path: "prompt",
      message: `${model.name} sets its own version, so drop --v, --version and --niji or pick another Midjourney model`,
    })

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
  for (const role of SINGLE_ROLES) {
    if (references.filter((reference) => reference.role === role).length > 1)
      issues.push({ path: "references", message: `takes at most one ${role} reference` })
  }
  if (has("last-frame") && !has("first-frame") && !hasCapability(model, "last-frame")) {
    issues.push({ path: "references", message: "a last frame needs a first frame" })
  }
  const source = sourceOf(model)
  if (
    source &&
    !references.some((reference) => source === "reference" || mediaOf(reference) === source)
  )
    issues.push({ path: "references", message: `${model.name} needs a ${source} to work on` })
  if (model.framesAlone && (has("first-frame") || has("last-frame")) && has("reference")) {
    issues.push({
      path: "references",
      message: `${model.name} takes frames or references, not both`,
    })
  }

  const params = { ...defaultsOf(model.params), ...given }
  const questions =
    model.modality === "decision" ? questionsOf(model, input.questions, issues) : undefined
  if (model.modality === "decision") {
    if (!prompt && !references.length)
      issues.push({
        path: "prompt",
        message: `${model.name} needs a prompt or a reference to decide on`,
      })
    if (
      params.mediaResolution === "ultra_high" &&
      references.some((reference) => mediaOf(reference) !== "image")
    )
      issues.push({ path: "params.mediaResolution", message: "ultra_high is for images only" })
  } else if (input.questions !== undefined) {
    issues.push({ path: "questions", message: `${model.name} takes no questions` })
  }

  if (issues.length) return { ok: false, issues }
  return { ok: true, value: { prompt, references, params, ...(questions && { questions }) } }
}

function questionsOf(model: Model, raw: unknown, issues: Issue[]): Questions | undefined {
  if (raw === undefined) {
    issues.push({ path: "questions", message: `${model.name} needs questions` })
    return undefined
  }
  const parsed = questionsSchema.safeParse(raw)
  if (!parsed.success) {
    for (const issue of parsed.error.issues)
      issues.push({ path: ["questions", ...issue.path].join("."), message: issue.message })
    return undefined
  }
  for (const [key, { type }] of Object.entries(parsed.data)) {
    if (!hasCapability(model, type))
      issues.push({
        path: `questions.${key}.type`,
        message: `${model.name} does not answer ${type}`,
      })
  }
  if (!answersFit(parsed.data))
    issues.push({
      path: "questions",
      message: "would answer more than Obsura stores per task; split them",
    })
  return parsed.data
}
