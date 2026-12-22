import { mediaOf, type Reference } from "./input"
import { type Model, sourceOf } from "./model"
import { type ChoiceKey, defaultsOf, type Params } from "./params"
import type { Usage } from "./result"

export type PriceUnit = "output" | "call" | "second" | "minute" | "million-tokens"

export type Rate = { amount: number; currency: "CNY" | "USD" }

export type Rates = Rate | { by: ChoiceKey; rates: Readonly<Record<string, Rate>> }

export type Pricing = {
  rates: Rates
  videoIn?: Rates
  inputVideoSecond?: Rates
  referenceImage?: Rate
} & (
  | { per: "output" | "call" | "second" | "minute" }
  | { per: "million-tokens"; tokensOf: (params: Partial<Params>, inputs: Inputs) => number | null }
)

export type Price = Rate & { per: PriceUnit }

export const CNY_PER_USD = 7.2

export const usdOf = (rate: Rate, units = 1) =>
  (rate.currency === "CNY" ? rate.amount / CNY_PER_USD : rate.amount) * units

export type Inputs = { images: number; videoIn: boolean }

const requiredInputsOf = (model: Model): Inputs => ({
  images: 0,
  videoIn: sourceOf(model) === "video",
})

export function inputsOf(references: readonly Reference[]): Inputs {
  const media = references.map(mediaOf)
  return {
    images: media.filter((kind) => kind === "image").length,
    videoIn: media.includes("video"),
  }
}

function rateOf(rates: Rates, model: Model, params: Partial<Params>): Rate | null {
  if (!("by" in rates)) return rates
  const value = params[rates.by] ?? model.params[rates.by]?.default
  return value === undefined ? null : (rates.rates[value] ?? null)
}

export function priceOf(
  model: Model,
  params: Partial<Params> = {},
  inputs = requiredInputsOf(model)
): Price | null {
  const pricing = model.price
  if (!pricing) return null
  const rate = rateOf((inputs.videoIn && pricing.videoIn) || pricing.rates, model, params)
  return rate && { ...rate, per: pricing.per }
}

export const outputsOf = (model: Model, params: Partial<Params>) =>
  model.outputsPerRun ?? params.count ?? params.layers ?? 1

function tokensUsd(
  model: Model,
  params: Partial<Params>,
  price: Price,
  inputs: Inputs
): number | null {
  if (model.price?.per !== "million-tokens") return null
  const tokens = model.price.tokensOf({ ...defaultsOf(model.params), ...params }, inputs)
  return tokens === null ? null : usdOf(price, tokens / 1_000_000)
}

function runUsd(model: Model, params: Partial<Params>, inputs: Inputs): number | null {
  const price = priceOf(model, params, inputs)
  if (!price) return null
  const references = model.price?.referenceImage
    ? usdOf(model.price.referenceImage, inputs.images)
    : 0
  const outputs = outputsOf(model, params)
  switch (price.per) {
    case "output":
      return usdOf(price, outputs) + references
    case "call":
      return usdOf(price) + references
    case "second":
      return params.duration === undefined || (model.price?.inputVideoSecond && inputs.videoIn)
        ? null
        : usdOf(price, params.duration) + references
    case "minute":
      return null
    case "million-tokens": {
      const each = tokensUsd(model, params, price, inputs)
      return each === null ? null : each * outputs + references
    }
  }
}

export type Quote = { usd: number | null; price: Price | null }

export function quoteOf(
  model: Model,
  params: Partial<Params>,
  runs: number,
  inputs = requiredInputsOf(model)
): Quote {
  const run = runUsd(model, params, inputs)
  return { usd: run === null ? null : run * runs, price: priceOf(model, params, inputs) }
}

export function costOf(
  model: Model,
  params: Partial<Params>,
  delivered: { runs: number; outputs: number } & Usage,
  inputs = requiredInputsOf(model)
): number | null {
  if (delivered.runs === 0) return 0
  const price = priceOf(model, params, inputs)
  if (!price) return null
  const references = model.price?.referenceImage
    ? usdOf(model.price.referenceImage, inputs.images) * delivered.runs
    : 0
  if (price.per === "million-tokens" && delivered.tokens !== undefined)
    return usdOf(price, delivered.tokens / 1_000_000) + references
  if (price.per === "million-tokens") {
    const each = tokensUsd(model, params, price, inputs)
    return each === null ? null : each * delivered.outputs + references
  }
  if (model.price?.inputVideoSecond && inputs.videoIn) return null
  if (price.per === "second" && delivered.seconds !== undefined)
    return usdOf(price, delivered.seconds) + references
  if (price.per === "minute" && delivered.seconds !== undefined)
    return usdOf(price, delivered.seconds / 60) + references
  if (price.per === "output") return usdOf(price, delivered.outputs) + references
  const run = runUsd(model, params, inputs)
  return run === null ? null : run * delivered.runs
}
