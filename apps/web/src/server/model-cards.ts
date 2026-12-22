import {
  defaultsOf,
  maxRunsOf,
  type Model,
  promptUseOf,
  type ParamKey,
  type ParamSpec,
  type Pricing,
  questionsSchema,
  quoteOf,
  type Rate,
  type Rates,
  referenceMediaOf,
  rolesOf,
  sourceOf,
} from "@workspace/model-providers"
import { z } from "zod"

const rounded = (value: number) =>
  Math.abs(value) >= 1 ? +value.toFixed(4) : +value.toPrecision(4)

const roundedNumbers = (_: string, field: unknown) =>
  typeof field === "number" ? rounded(field) : field

export const toJson = (value: unknown) => JSON.stringify(value, roundedNumbers)

const runUsdOf = (model: Model) => quoteOf(model, defaultsOf(model.params), 1).usd

export const indexEntryOf = (model: Model) => ({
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

function referencesOf(model: Model) {
  const roles = rolesOf(model)
  if (!roles.length) return "none" as const
  const source = sourceOf(model)
  return {
    max: model.maxReferences,
    roles,
    media: referenceMediaOf(model),
    mimes: model.referenceMimes,
    required: source === "reference" ? true : source,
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
    price.inputVideoSecond && `plus ${ratesText(price.inputVideoSecond)} per second of input video`,
    price.referenceImage && `plus ${rateText(price.referenceImage)} per reference image`,
  ]
    .filter(Boolean)
    .join("; ")
}

const QUESTIONS_SCHEMA = z.toJSONSchema(questionsSchema, { io: "input" })

export const specOf = (model: Model) => ({
  ...indexEntryOf(model),
  prompt: promptUseOf(model),
  params: paramsSchemaOf(model.params),
  ...(model.modality === "decision" && { questions: QUESTIONS_SCHEMA }),
  references: referencesOf(model),
  maxRuns: maxRunsOf(model),
  outputsPerRun: model.outputsPerRun,
  price: priceOf(model.price),
})

export function cardsOf(picked: Model[]) {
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
