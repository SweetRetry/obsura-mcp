import { createFileRoute, Link, useRouter } from "@tanstack/react-router"
import {
  controlsOf,
  type MediaModel,
  type MediaModality,
  models,
  defaultsOf,
  outputsOf,
  type Provider,
  type ProviderId,
  providers,
  quoteOf,
  type Rate,
  type Rates,
  usdOf,
} from "@workspace/model-providers"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@workspace/ui/components/sheet"
import { Switch } from "@workspace/ui/components/switch"
import { ToggleGroup, ToggleGroupItem } from "@workspace/ui/components/toggle-group"
import { Fragment, useState } from "react"
import { toast } from "sonner"
import { z } from "zod"

import { CopyButton } from "@/components/app/copy-button"
import { PageHeader } from "@/components/app/page-header"
import { modelsPage, switchEntry } from "@/server/admin.functions"

const KINDS = { image: "Image", video: "Video", audio: "Audio" } as const
const ORDER = Object.keys(KINDS) as MediaModality[]

const search = z.object({
  provider: z.enum(providers.map((provider) => provider.id)).optional(),
  kind: z.enum(ORDER).optional(),
})

export const Route = createFileRoute("/_app/models")({
  validateSearch: search,
  loader: () => modelsPage(),
  head: () => ({ meta: [{ title: "Models" }] }),
  component: Models,
})

/*
 * Cards grouped by provider, whose own switch heads its group: what it turns off is what sits
 * under it. A card keeps what is compared or switched (name, inputs, kind, price in USD, on); the
 * rest opens in a sheet.
 */
function Models() {
  const data = Route.useLoaderData()
  const { provider: only, kind } = Route.useSearch()
  const navigate = Route.useNavigate()
  const offModels = new Set(data.offModels)
  const offProviders = new Set<string>(data.offProviders)
  const keyless = new Set<string>(data.keyless)

  return (
    <>
      <PageHeader crumbs={[{ label: "Models" }]} />
      <div className="flex flex-col gap-8 p-4 lg:p-6">
        <div className="flex flex-wrap gap-x-8 gap-y-2">
          <Filter
            label="Provider"
            all="All providers"
            options={providers.map(({ id, name }) => [id, name])}
            value={only}
            onChange={(provider) => navigate({ search: (prev) => ({ ...prev, provider }) })}
          />
          <Filter
            label="Kind"
            all="All kinds"
            options={ORDER.map((id) => [id, KINDS[id]])}
            value={kind}
            onChange={(next) => navigate({ search: (prev) => ({ ...prev, kind: next }) })}
          />
        </div>
        {providers
          .filter((provider) => !only || provider.id === only)
          .map((provider) => (
            <ProviderModels
              key={provider.id}
              provider={provider}
              kind={kind}
              providerOff={offProviders.has(provider.id)}
              keyless={keyless.has(provider.id)}
              offModels={offModels}
            />
          ))}
      </div>
    </>
  )
}

const ALL = "all"

/** One choice among a few, all in view. Pressing the chosen one again clears it. */
function Filter<T extends MediaModality | ProviderId>({
  label,
  all,
  options,
  value,
  onChange,
}: {
  label: string
  all: string
  options: [T, string][]
  value: T | undefined
  onChange: (value: T | undefined) => void
}) {
  return (
    <ToggleGroup
      aria-label={label}
      spacing={1}
      value={[value ?? ALL]}
      onValueChange={([next]: string[]) => onChange(options.find(([id]) => id === next)?.[0])}
    >
      <ToggleGroupItem value={ALL}>{all}</ToggleGroupItem>
      {options.map(([id, name]) => (
        <ToggleGroupItem key={id} value={id}>
          {name}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

function ProviderModels({
  provider,
  kind,
  providerOff,
  keyless,
  offModels,
}: {
  provider: Provider
  kind: MediaModality | undefined
  providerOff: boolean
  keyless: boolean
  offModels: Set<string>
}) {
  const own = models
    .filter((model) => model.provider === provider.id && (!kind || model.modality === kind))
    .sort((a, b) => ORDER.indexOf(a.modality) - ORDER.indexOf(b.modality))
  if (!own.length) return null
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center gap-4 text-sm">
        <h2 className="text-base font-semibold">{provider.name}</h2>
        {/* One note at a time: an off provider needs no key warning until it is back on. */}
        {keyless && !providerOff && (
          <span className="inline-flex items-start gap-2 text-warning">
            <span className="mt-2 size-1.5 shrink-0 rounded-full bg-warning" aria-hidden />
            No API key. Set {provider.keyEnv}.
          </span>
        )}
        {providerOff && (
          <span className="text-muted-foreground">Off. Clients can't use its models.</span>
        )}
        {/* Padded like a card, so it lines up with the switches below it. */}
        <span className="ml-auto pr-4">
          <EntrySwitch kind="provider" id={provider.id} name={provider.name} on={!providerOff} />
        </span>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {own.map((model) => (
          <li key={model.id}>
            <ModelCard model={model} on={!offModels.has(model.id)} held={providerOff} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The name opens the details, and its hit area is the whole card. The switch sits above it. */
function ModelCard({ model, on, held }: { model: MediaModel; on: boolean; held: boolean }) {
  return (
    <Sheet>
      <Card className="relative h-full">
        <CardHeader>
          <CardTitle>
            <SheetTrigger
              render={
                <button
                  type="button"
                  className="text-left outline-none group-hover/card:underline after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
                >
                  {model.name}
                </button>
              }
            />
          </CardTitle>
          <CardDescription className="first-letter:uppercase">
            {inputsOf(model).join(", ") || "A prompt only"}
          </CardDescription>
          <CardAction className="relative z-10">
            <EntrySwitch kind="model" id={model.id} name={model.name} on={on} held={held} />
          </CardAction>
        </CardHeader>
        <CardContent className="mt-auto flex items-baseline justify-between gap-4">
          <span className="flex gap-4 text-muted-foreground">
            {KINDS[model.modality]}
            {model.guide && (
              <Link
                to="/models/$modelId/guide"
                params={{ modelId: model.id }}
                className="relative z-10 text-primary hover:underline"
              >
                Prompt guide
              </Link>
            )}
          </span>
          <span className="text-right tabular-nums">{priceLine(model)}</span>
        </CardContent>
      </Card>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{model.name}</SheetTitle>
          <SheetDescription>
            {KINDS[model.modality]}, {priceLine(model)}
          </SheetDescription>
        </SheetHeader>
        <Details model={model} />
      </SheetContent>
    </Sheet>
  )
}

/**
 * What a run costs in USD at the model's defaults, as one figure or the range over the control
 * that sets the price. Video is per second whatever the provider bills (tokens or seconds), so
 * every video model reads in the same unit.
 */
function priceLine(model: MediaModel) {
  const defaults = defaultsOf(model.params)
  const rates = model.price?.rates
  // The model picks the length, so there is no run to quote.
  if (model.price?.per === "minute" && rates && !("by" in rates))
    return <span className="whitespace-nowrap">{dollars(usdOf(rates))} / min</span>
  const key =
    (rates && "by" in rates && rates.by) || (model.modality === "video" ? "resolution" : "quality")
  const spec = model.params[key]
  const values: (string | undefined)[] = spec && "options" in spec ? [...spec.options] : [undefined]
  // Per second for video; per delivered file otherwise.
  const per = model.modality === "video" ? defaults.duration : outputsOf(model, defaults)
  const usd = values
    .flatMap((value) => {
      const run = quoteOf(model, { ...defaults, ...(value && { [key]: value }) }, 1).usd
      return run === null || !per ? [] : [run / per]
    })
    .sort((x, y) => x - y)
  if (usd.length === 0) return "—"
  const low = usd[0]!
  const high = usd[usd.length - 1]!
  const range = low === high ? dollars(low) : `${dollars(low)}–${dollars(high)}`
  // The unit may wrap under the figure on a narrow screen; the figure itself never breaks.
  return (
    <>
      <span className="whitespace-nowrap">{range}</span>{" "}
      <span className="whitespace-nowrap">/ {UNIT[model.modality]}</span>
    </>
  )
}

const UNIT = { image: "image", video: "s", audio: "track" } as const

/** Two significant digits under a dollar: one image costs cents, and the range has to fit a row. */
const dollars = (value: number) =>
  value >= 1 ? `$${value.toFixed(2)}` : `$${Number(value.toPrecision(2))}`

const CAPABILITIES: Record<string, string> = {
  "image-edit": "edits an image",
  "multi-reference": "several references",
  "mask-edit": "mask",
  "sequential-images": "image series",
  "first-frame": "first frame",
  "first-last-frame": "first and last frame",
  "reference-to-video": "reference media",
  "reference-to-audio": "reference media",
  "layer-decomposition": "splits into layers",
  "video-edit": "edits a video",
  "video-extend": "extends a video",
  "web-search": "web search",
}

/** What a model takes besides a prompt. */
const inputsOf = (model: MediaModel) =>
  model.capabilities
    .filter((capability) => !capability.startsWith("text-to-"))
    .map((capability) => CAPABILITIES[capability] ?? capability)

/** What a card leaves out: the id clients pass as `model`, the settings and the provider's own prices. */
function Details({ model }: { model: MediaModel }) {
  const controls = controlsOf(model.params)
  return (
    <div className="flex flex-col gap-8 px-4 pb-4">
      <p className="flex items-center gap-1">
        <span className="min-w-0 font-mono text-xs break-all text-muted-foreground">
          {model.id}
        </span>
        <CopyButton text={model.id} label={`Copy ${model.name} id`} />
      </p>
      {controls.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="font-medium">Settings</h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {controls.map((control) => (
              <Fragment key={control.key}>
                <dt className="text-muted-foreground">{control.label}</dt>
                <dd>
                  {"options" in control
                    ? (control.options as readonly string[]).join(", ")
                    : "min" in control
                      ? `${control.min} to ${control.max}${control.unit ?? ""}`
                      : "On or off"}
                </dd>
              </Fragment>
            ))}
          </dl>
        </section>
      )}
      <section className="flex flex-col gap-2">
        <h3 className="font-medium">List price</h3>
        <ListPrice model={model} />
      </section>
      <Link to="/tasks" search={{ model: model.id }} className="text-primary hover:underline">
        View its generations
      </Link>
    </div>
  )
}

const UNITS = {
  output: "output",
  call: "task",
  second: "second",
  minute: "minute",
  "million-tokens": "1M tokens",
} as const

/** The provider's price as published, in its own currency: what the USD figure was converted from. */
function ListPrice({ model }: { model: MediaModel }) {
  const price = model.price
  if (!price) return <p className="text-muted-foreground">No published price</p>
  const one = (rate: Rate) =>
    `${rate.currency === "CNY" ? "¥" : "$"}${rate.amount} per ${UNITS[price.per]}`
  const table = (rates: Rates, note?: string) =>
    "by" in rates ? (
      Object.entries(rates.rates).map(([value, rate]) => (
        <Fragment key={`${note}${value}`}>
          <dt>{note ? `${value}, ${note}` : value}</dt>
          <dd className="tabular-nums">{one(rate)}</dd>
        </Fragment>
      ))
    ) : (
      <Fragment key={note ?? "all"}>
        <dt className="first-letter:uppercase">{note ?? "Any"}</dt>
        <dd className="tabular-nums">{one(rates)}</dd>
      </Fragment>
    )
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
      {table(price.rates)}
      {price.videoIn && table(price.videoIn, "video in")}
      {price.referenceImage && (
        <>
          <dt>Reference image</dt>
          <dd className="tabular-nums">
            {price.referenceImage.currency === "CNY" ? "¥" : "$"}
            {price.referenceImage.amount} each
          </dd>
        </>
      )}
    </dl>
  )
}

/**
 * Turns a model or provider on or off. Shows the new state at once and rolls back if the save
 * fails, with a toast only then. A model under an off provider keeps showing its own setting,
 * disabled, so turning the provider back on brings back exactly what it shows.
 */
function EntrySwitch({
  kind,
  id,
  name,
  on,
  held = false,
}: {
  kind: "model" | "provider"
  id: string
  name: string
  on: boolean
  held?: boolean
}) {
  const router = useRouter()
  const [pending, setPending] = useState<boolean | null>(null)
  return (
    <span className="inline-flex items-center gap-2">
      {/* The quiet dot DESIGN.md asks of a toggle: shown until the save is confirmed. Its slot is
          always there, left of the switch, so nothing shifts and the switches line up at the edge. */}
      <span
        aria-hidden
        className={
          pending === null
            ? "invisible size-1.5 rounded-full"
            : "size-1.5 rounded-full bg-muted-foreground motion-safe:animate-pulse"
        }
      />
      <Switch
        checked={pending ?? on}
        disabled={held || pending !== null}
        aria-label={held ? `${name} on (its provider is off)` : `${name} on`}
        onCheckedChange={async (next: boolean) => {
          setPending(next)
          try {
            await switchEntry({ data: { kind, id, on: next } })
            await router.invalidate()
          } catch {
            toast.error(`Could not turn ${name} ${next ? "on" : "off"}. Try again.`)
          } finally {
            setPending(null)
          }
        }}
      />
    </span>
  )
}
