import {
  defaultsOf,
  maxRunsOf,
  type MediaModel,
  type ParamKey,
  type ParamSpec,
  type Pricing,
  quoteOf,
  type Rate,
  type Rates,
  rolesOf,
} from "@workspace/model-providers"

const roundedNumbers = (_: string, field: unknown) =>
  typeof field === "number" ? +field.toFixed(4) : field

export const toJson = (value: unknown) => JSON.stringify(value, roundedNumbers)

const runUsdOf = (model: MediaModel) => quoteOf(model, defaultsOf(model.params), 1).usd

export const indexEntryOf = (model: MediaModel) => ({
  id: model.id,
  name: model.name,
  modality: model.modality,
  capabilities: model.capabilities,
  runUsd: runUsdOf(model),
})

type Constraint = NonNullable<ParamSpec[ParamKey]>

function propertyOf(constraint: Constraint) {
  if ("options" in constraint) return { enum: constraint.options, default: constraint.default }
  if ("min" in constraint)
    return {
      type: constraint.step === 1 ? "integer" : "number",
      minimum: constraint.min,
      maximum: constraint.max,
      ...(constraint.step !== 1 && { multipleOf: constraint.step }),
      default: constraint.default,
    }
  return { type: "boolean", default: constraint.default }
}

const paramsSchemaOf = (spec: ParamSpec) => ({
  type: "object",
  properties: Object.fromEntries(
    Object.entries(spec).map(([key, constraint]) => [key, propertyOf(constraint)])
  ),
  additionalProperties: false,
})

function referencesOf(model: MediaModel) {
  const roles = rolesOf(model)
  if (!roles.length) return "none"
  return {
    max: model.maxReferences,
    roles,
    media: model.modality === "image" ? ["image"] : ["image", "video", "audio"],
    required: model.mode ? true : undefined,
    framesOrReferences: model.framesAlone,
  }
}

const PER = {
  output: "per output",
  call: "per run",
  second: "per second of video",
  minute: "per minute of audio",
  "million-tokens": "per million tokens",
} as const

const rateText = ({ amount, currency }: Rate) => `${amount} ${currency}`

const ratesText = (rates: Rates) =>
  "by" in rates
    ? Object.entries(rates.rates)
        .map(([value, rate]) => `${rateText(rate)} at ${value}`)
        .join(", ")
    : rateText(rates)

function priceOf(price: Pricing | null) {
  if (!price) return "unknown"
  return [
    `${ratesText(price.rates)} ${PER[price.per]}`,
    price.videoIn && `with a video reference ${ratesText(price.videoIn)}`,
    price.referenceImage && `plus ${rateText(price.referenceImage)} per reference image`,
  ]
    .filter(Boolean)
    .join("; ")
}

export const specOf = (model: MediaModel) => ({
  ...indexEntryOf(model),
  prompt: model.mode === "layers" ? "optional" : "required",
  params: paramsSchemaOf(model.params),
  references: referencesOf(model),
  maxRuns: maxRunsOf(model),
  outputsPerRun: model.outputsPerRun,
  price: priceOf(model.price),
})

export function cardsOf(picked: MediaModel[]) {
  const shown = new Map<string, string>()
  return picked.map((model) => {
    const spec = toJson(specOf(model))
    if (!model.guide) return spec
    const earlier = shown.get(model.guide)
    if (earlier) return `${spec}\n\nPrompt guide: the same as ${earlier} above.`
    shown.set(model.guide, model.name)
    return `${spec}\n\n${model.guide}`
  })
}
