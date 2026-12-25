import { createFileRoute, Link, useRouter } from "@tanstack/react-router"
import {
  controlsOf,
  defaultsOf,
  type Model,
  type Modality,
  models,
  outputsOf,
  type Provider,
  providers,
  quoteOf,
  type Rate,
  type Rates,
  usdOf,
} from "@workspace/model-providers"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@workspace/ui/components/input-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@workspace/ui/components/sheet"
import { Switch } from "@workspace/ui/components/switch"
import {
  ArrowUpRightIcon,
  BookOpenIcon,
  FilmIcon,
  ImageIcon,
  ListChecksIcon,
  MusicIcon,
  SearchIcon,
  SearchXIcon,
  SlidersHorizontalIcon,
  XIcon,
} from "lucide-react"
import { Fragment, useState } from "react"
import { toast } from "sonner"
import { z } from "zod"

import { CopyButton } from "@/components/app/copy-button"
import { MAKERS, ModelLogo } from "@/components/app/model-label"
import { PageHeader } from "@/components/app/page-header"
import { PageShell } from "@/components/app/page-shell"
import { modelsPage, switchEntry } from "@/server/models.functions"

const KINDS = { image: "Image", video: "Video", audio: "Audio", decision: "Decision" } as const
const ORDER = Object.keys(KINDS) as Modality[]
const ALL = "all"

const PROVIDER_BY_ID = new Map(providers.map((provider) => [provider.id, provider]))
const SORTED_MODELS = [...models].sort(
  (a, b) => ORDER.indexOf(a.modality) - ORDER.indexOf(b.modality) || a.name.localeCompare(b.name)
)

const search = z.object({
  q: z.string().optional(),
  provider: z.enum(providers.map((provider) => provider.id)).optional(),
  kind: z.enum(ORDER).optional(),
})

export const Route = createFileRoute("/_app/models")({
  staleTime: 60_000,
  validateSearch: search,
  loader: () => modelsPage(),
  head: () => ({ meta: [{ title: "Models" }] }),
  component: Models,
})

function Models() {
  const data = Route.useLoaderData()
  const { q, provider: only, kind } = Route.useSearch()
  const navigate = Route.useNavigate()
  const [query, setQuery] = useState(q ?? "")

  const offModels = new Set(data.offModels)
  const offProviders = new Set<string>(data.offProviders)
  const keyless = new Set<string>(data.keyless)

  const term = query.trim().toLowerCase()
  const visible = SORTED_MODELS.filter((model) => {
    if (only && model.provider !== only) return false
    if (kind && model.modality !== kind) return false
    if (term && !model.name.toLowerCase().includes(term) && !model.id.toLowerCase().includes(term))
      return false
    return true
  })

  const activeCount = visible.filter(
    (model) => !offModels.has(model.id) && !offProviders.has(model.provider)
  ).length

  const providerIssues = providers.filter(
    (provider) => offProviders.has(provider.id) || keyless.has(provider.id)
  ).length

  const filtered = Boolean(term || only || kind)

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Models" }]}
        actions={
          <ProvidersDrawer
            offProviders={offProviders}
            offModels={offModels}
            keyless={keyless}
            issueCount={providerIssues}
          />
        }
      />

      <PageShell>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-full sm:w-64 lg:w-72">
            <InputGroup>
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                value={query}
                onChange={(event) => {
                  const next = event.currentTarget.value
                  setQuery(next)
                  void navigate({
                    search: (prev) => ({ ...prev, q: next.trim() || undefined }),
                    replace: true,
                  })
                }}
                placeholder="Search models"
                aria-label="Search models"
              />
              {query && (
                <InputGroupAddon align="inline-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery("")
                      void navigate({
                        search: (prev) => ({ ...prev, q: undefined }),
                        replace: true,
                      })
                    }}
                  >
                    <XIcon />
                  </Button>
                </InputGroupAddon>
              )}
            </InputGroup>
          </div>

          <Select
            value={only ?? ALL}
            onValueChange={(value) =>
              void navigate({
                search: (prev) => ({
                  ...prev,
                  provider:
                    value === ALL ? undefined : providers.find((item) => item.id === value)?.id,
                }),
              })
            }
          >
            <SelectTrigger aria-label="Provider" className="w-44">
              <SelectValue>
                {(value: string) =>
                  value === ALL
                    ? "All providers"
                    : (PROVIDER_BY_ID.get(value as Provider["id"])?.name ?? value)
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All providers</SelectItem>
              {providers.map((provider) => (
                <SelectItem key={provider.id} value={provider.id}>
                  {provider.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={kind ?? ALL}
            onValueChange={(value) =>
              void navigate({
                search: (prev) => ({
                  ...prev,
                  kind: value === ALL ? undefined : (value as Modality),
                }),
              })
            }
          >
            <SelectTrigger aria-label="Type" className="w-36">
              <SelectValue>
                {(value: string) => (value === ALL ? "All types" : KINDS[value as Modality])}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All types</SelectItem>
              {ORDER.map((id) => (
                <SelectItem key={id} value={id}>
                  {KINDS[id]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {filtered && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setQuery("")
                void navigate({ search: {} })
              }}
            >
              Reset
            </Button>
          )}

          <span className="ml-auto text-xs text-muted-foreground tabular-nums">
            {activeCount} / {visible.length} active
          </span>
        </div>

        {visible.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SearchXIcon />
              </EmptyMedia>
              <EmptyTitle>No matching models</EmptyTitle>
            </EmptyHeader>
            <EmptyContent>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setQuery("")
                  void navigate({ search: {} })
                }}
              >
                Clear filters
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((model) => {
              const provider = PROVIDER_BY_ID.get(model.provider)
              const providerOff = offProviders.has(model.provider)
              const missingKey = keyless.has(model.provider)
              return (
                <li key={model.id}>
                  <ModelCard
                    model={model}
                    providerName={provider?.name ?? model.provider}
                    on={!offModels.has(model.id)}
                    held={providerOff}
                    missingKey={missingKey && !providerOff}
                  />
                </li>
              )
            })}
          </ul>
        )}
      </PageShell>
    </>
  )
}

function ProvidersDrawer({
  offProviders,
  offModels,
  keyless,
  issueCount,
}: {
  offProviders: Set<string>
  offModels: Set<string>
  keyless: Set<string>
  issueCount: number
}) {
  return (
    <Sheet>
      <SheetTrigger render={<Button variant="outline" size="sm" />}>
        <SlidersHorizontalIcon data-icon="inline-start" />
        <span>Providers</span>
        {issueCount > 0 && (
          <span
            aria-label={`${issueCount} attention`}
            className="size-1.5 rounded-full bg-warning"
          />
        )}
      </SheetTrigger>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Providers</SheetTitle>
          <SheetDescription>Master switches and API key status.</SheetDescription>
        </SheetHeader>
        <ul className="flex flex-col gap-3 p-4">
          {providers.map((provider) => {
            const own = models.filter((model) => model.provider === provider.id)
            const providerOff = offProviders.has(provider.id)
            const missingKey = keyless.has(provider.id)
            const active = providerOff ? 0 : own.filter((model) => !offModels.has(model.id)).length
            return (
              <li
                key={provider.id}
                className="flex items-start justify-between gap-4 rounded-xl border border-border/80 bg-background/60 p-4"
              >
                <div className="flex min-w-0 flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-foreground">{provider.name}</span>
                    <span className="text-xs text-subtle-foreground tabular-nums">
                      {active}/{own.length}
                    </span>
                  </div>
                  {providerOff ? (
                    <span className="text-xs text-muted-foreground">Off</span>
                  ) : missingKey ? (
                    <span className="inline-flex items-center gap-1.5 text-xs text-warning">
                      <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
                      Missing <code className="font-mono">{provider.keyEnv}</code>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
                      Ready
                    </span>
                  )}
                </div>
                <EntrySwitch
                  kind="provider"
                  id={provider.id}
                  name={provider.name}
                  on={!providerOff}
                />
              </li>
            )
          })}
        </ul>
      </SheetContent>
    </Sheet>
  )
}

const MODALITY_ICON = {
  image: ImageIcon,
  video: FilmIcon,
  audio: MusicIcon,
  decision: ListChecksIcon,
} as const

function ModelCard({
  model,
  providerName,
  on,
  held,
  missingKey,
}: {
  model: Model
  providerName: string
  on: boolean
  held: boolean
  missingKey: boolean
}) {
  const ModalityIcon = MODALITY_ICON[model.modality]
  const active = on && !held
  const inputs = inputsOf(model)
  const shown = inputs.slice(0, MAX_CHIPS)
  const hidden = inputs.length - shown.length

  return (
    <Sheet>
      <Card variant={active ? "interactive" : "muted"} className="relative h-full">
        <CardHeader>
          <div className="flex min-w-0 items-start gap-3">
            <ModelLogo maker={model.maker} className="mt-0.5 size-5" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <CardTitle className="truncate text-sm font-medium">
                <SheetTrigger
                  render={
                    <button
                      type="button"
                      className="max-w-full truncate text-left text-foreground outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                    >
                      {model.name}
                    </button>
                  }
                />
              </CardTitle>
              <span className="truncate text-xs text-muted-foreground">
                {MAKERS[model.maker].name}
              </span>
            </div>
          </div>
          <CardAction className="relative z-10">
            <div className="flex flex-col items-end gap-1">
              <EntrySwitch kind="model" id={model.id} name={model.name} on={on} held={held} />
              {held && <Badge variant="secondary">Provider off</Badge>}
              {missingKey && <Badge variant="warning">No key</Badge>}
            </div>
          </CardAction>
        </CardHeader>

        <CardContent className="flex flex-wrap gap-1.5">
          <Badge variant="outline">
            <ModalityIcon data-icon="inline-start" />
            {KINDS[model.modality]}
          </Badge>
          {shown.map((input) => (
            <Badge key={input} variant="secondary">
              {input}
            </Badge>
          ))}
          {hidden > 0 && (
            <Badge variant="secondary" title={inputs.slice(MAX_CHIPS).join(", ")}>
              +{hidden}
            </Badge>
          )}
        </CardContent>

        <CardFooter className="mt-auto justify-between gap-3">
          <span className="shrink-0 font-mono text-sm text-foreground tabular-nums">
            {priceLine(model)}
          </span>
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-xs text-subtle-foreground">{providerName}</span>
            {model.skill && (
              <Link
                to="/skills/$skillName"
                params={{ skillName: model.skill }}
                aria-label={`${model.name} skill`}
                className="relative z-10 inline-flex shrink-0 items-center text-muted-foreground transition-colors hover:text-primary"
              >
                <BookOpenIcon className="size-3.5" />
              </Link>
            )}
          </div>
        </CardFooter>
      </Card>

      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <ModelLogo maker={model.maker} className="size-4" />
            {model.name}
          </SheetTitle>
          <SheetDescription className="flex items-center gap-2 pt-1">
            <Badge variant="outline">{KINDS[model.modality]}</Badge>
          </SheetDescription>
        </SheetHeader>
        <Details model={model} providerName={providerName} on={on} held={held} />
      </SheetContent>
    </Sheet>
  )
}

const MAX_CHIPS = 3

function priceLine(model: Model) {
  const defaults = defaultsOf(model.params)
  const rates = model.price?.rates
  if (model.price?.per === "minute" && rates && !("by" in rates))
    return <PerUnit amount={dollars(usdOf(rates))} unit="min" />
  if (model.modality === "decision" && rates && !("by" in rates))
    return <PerUnit amount={dollars(usdOf(rates))} unit="M tokens" />
  const key =
    (rates && "by" in rates && rates.by) || (model.modality === "video" ? "resolution" : "quality")
  const spec = model.params[key]
  const values: (string | undefined)[] = spec && "options" in spec ? [...spec.options] : [undefined]
  const per = model.modality === "video" ? defaults.duration : outputsOf(model, defaults)
  const usd = values
    .flatMap((value) => {
      const run = quoteOf(model, { ...defaults, ...(value && { [key]: value }) }, 1).usd
      return run === null || !per ? [] : [run / per]
    })
    .sort((x, y) => x - y)
  if (usd.length === 0)
    return (
      <span className="font-sans text-xs text-muted-foreground">
        {model.price ? "Priced by input" : "No list price"}
      </span>
    )
  const low = usd[0]!
  const high = usd[usd.length - 1]!
  const range = low === high ? dollars(low) : `${dollars(low)}–${dollars(high)}`
  return <PerUnit amount={range} unit={UNIT[model.modality]} />
}

const PerUnit = ({ amount, unit }: { amount: string; unit: string }) => (
  <span className="whitespace-nowrap">
    {amount}
    <span className="text-xs text-muted-foreground">/{unit}</span>
  </span>
)

const UNIT = { image: "img", video: "s", audio: "track", decision: "call" } as const

const dollars = (value: number) =>
  value >= 1 ? `$${value.toFixed(2)}` : `$${Number(value.toPrecision(2))}`

const CAPABILITIES: Record<string, string> = {
  "image-edit": "Image edit",
  "multi-reference": "Multi-ref",
  "mask-edit": "Mask",
  "first-frame": "First frame",
  "last-frame": "End frame",
  "first-last-frame": "Start/end frame",
  "reference-to-video": "Ref media",
  "reference-to-audio": "Ref audio",
  "layer-decomposition": "Layers",
  upscale: "Upscale",
  svg: "SVG",
  "video-to-image": "Video ref",
  "video-edit": "Video edit",
  "video-extend": "Extend",
  "draft-to-final": "Finish a draft",
  "multi-turn": "Multi-turn",
  "web-search": "Web search",
  noul: "Yes / no",
  choice: "Choice",
  score: "Score",
}

const inputsOf = (model: Model) =>
  model.capabilities
    .filter((capability) => !capability.startsWith("text-to-"))
    .map((capability) => CAPABILITIES[capability] ?? capability)

function Details({
  model,
  providerName,
  on,
  held,
}: {
  model: Model
  providerName: string
  on: boolean
  held: boolean
}) {
  const controls = controlsOf(model.params)
  return (
    <div className="flex flex-col gap-6 p-4">
      <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/60 px-3 py-2">
        <span className="min-w-0 font-mono text-xs break-all text-muted-foreground">
          {model.id}
        </span>
        <CopyButton text={model.id} label={`Copy ${model.name} ID`} />
      </div>

      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          {held ? "Provider is off" : on ? "Enabled" : "Disabled"}
        </span>
        <EntrySwitch kind="model" id={model.id} name={model.name} on={on} held={held} />
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-border/60 pt-4 text-xs">
        <dt className="text-muted-foreground">Maker</dt>
        <dd className="flex items-center justify-end gap-1.5 text-foreground">
          <ModelLogo maker={model.maker} />
          {MAKERS[model.maker].name}
        </dd>
        <dt className="text-muted-foreground">Provider</dt>
        <dd className="text-right text-foreground">{providerName}</dd>
      </dl>

      {controls.length > 0 && (
        <section className="flex flex-col gap-2.5 border-t border-border/60 pt-4">
          <h3 className="text-xs font-medium text-muted-foreground">Parameters</h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-xs">
            {controls.map((control) => (
              <Fragment key={control.key}>
                <dt className="text-muted-foreground">{control.label}</dt>
                <dd className="text-right text-foreground">
                  {"options" in control
                    ? (control.options as readonly string[]).join(", ")
                    : "min" in control
                      ? `${control.min}–${control.max}${control.unit ?? ""}`
                      : "On / Off"}
                </dd>
              </Fragment>
            ))}
          </dl>
        </section>
      )}

      <section className="flex flex-col gap-2.5 border-t border-border/60 pt-4">
        <h3 className="text-xs font-medium text-muted-foreground">List price</h3>
        <ListPrice model={model} />
      </section>

      <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-4">
        <Button
          size="sm"
          render={
            <Link
              to={model.modality === "decision" ? "/log" : "/assets"}
              search={{ model: model.id }}
            />
          }
          nativeButton={false}
        >
          {model.modality === "decision" ? "View in log" : "View assets"}
          <ArrowUpRightIcon data-icon="inline-end" />
        </Button>
        {model.skill && (
          <Button
            variant="outline"
            size="sm"
            render={<Link to="/skills/$skillName" params={{ skillName: model.skill }} />}
            nativeButton={false}
          >
            <BookOpenIcon data-icon="inline-start" />
            Skill
          </Button>
        )}
      </div>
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

function ListPrice({ model }: { model: Model }) {
  const price = model.price
  if (!price) return <p className="text-xs text-muted-foreground">No published price</p>
  const one = (rate: Rate) =>
    `${rate.currency === "CNY" ? "¥" : "$"}${rate.amount} / ${UNITS[price.per]}`
  const table = (rates: Rates, note?: string) =>
    "by" in rates ? (
      Object.entries(rates.rates).map(([value, rate]) => (
        <Fragment key={`${note}${value}`}>
          <dt className="text-muted-foreground">{note ? `${value} (${note})` : value}</dt>
          <dd className="text-right font-mono text-foreground tabular-nums">{one(rate)}</dd>
        </Fragment>
      ))
    ) : (
      <Fragment key={note ?? "all"}>
        <dt className="text-muted-foreground first-letter:uppercase">{note ?? "Standard"}</dt>
        <dd className="text-right font-mono text-foreground tabular-nums">{one(rates)}</dd>
      </Fragment>
    )
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-xs">
      {table(price.rates)}
      {price.videoIn && table(price.videoIn, "video in")}
      {price.inputVideoSecond && table(price.inputVideoSecond, "plus input video")}
      {price.referenceImage && (
        <>
          <dt className="text-muted-foreground">Reference image</dt>
          <dd className="text-right font-mono text-foreground tabular-nums">
            {price.referenceImage.currency === "CNY" ? "¥" : "$"}
            {price.referenceImage.amount} each
          </dd>
        </>
      )}
    </dl>
  )
}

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
      <span
        aria-hidden="true"
        className={
          pending === null
            ? "invisible size-1.5 rounded-full"
            : "size-1.5 rounded-full bg-primary motion-safe:animate-pulse"
        }
      />
      <Switch
        checked={pending ?? on}
        disabled={held || pending !== null}
        aria-label={held ? `${name} (provider off)` : name}
        onCheckedChange={async (next: boolean) => {
          setPending(next)
          try {
            await switchEntry({ data: { kind, id, on: next } })
            await router.invalidate({
              filter: (match) => match.routeId === Route.id || match.routeId === "/_app/",
            })
          } catch {
            toast.error(`Failed to update ${name}.`)
          } finally {
            setPending(null)
          }
        }}
      />
    </span>
  )
}
