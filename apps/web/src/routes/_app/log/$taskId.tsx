import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Spinner } from "@workspace/ui/components/spinner"
import { controlsOf, modelOf } from "@workspace/model-providers"
import {
  CircleAlertIcon,
  FileQuestionIcon,
  FileTextIcon,
  MusicIcon,
  RefreshCwIcon,
} from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { CopyButton } from "@/components/app/copy-button"
import { DecisionAnswers } from "@/components/app/decision-answers"
import { Facts, PromptFact, Row } from "@/components/app/facts"
import { LocalTime } from "@/components/app/local-time"
import { MediaPreview } from "@/components/app/media-preview"
import { ModelLabel } from "@/components/app/model-label"
import { OutputCaption, OutputNotes, OutputPlayer } from "@/components/app/output-view"
import { TaskState } from "@/components/app/task-state"
import { Viewer } from "@/components/app/viewer"
import { FitFrame } from "@/components/ui/fit-frame"
import { GenerationOverlay } from "@/components/ui/generation-overlay"
import { modelName, runs, usd } from "@/lib/format"
import { mediaOf } from "@/lib/output-media"
import { isOpen } from "@/lib/task-states"
import { taskDetail } from "@/server/tasks.functions"

export const Route = createFileRoute("/_app/log/$taskId")({
  staleTime: 30_000,
  loader: async ({ params }) => {
    const detail = await taskDetail({ data: { id: params.taskId } })
    if (!detail) throw notFound()
    return detail
  },
  head: () => ({ meta: [{ title: "Task" }] }),
  component: TaskView,
})

const RATIO = { image: 1, video: 16 / 9, audio: 4, decision: 1 }

const columnsOf = (tiles: number) =>
  tiles === 1
    ? ""
    : tiles <= 4
      ? "sm:grid-cols-2"
      : tiles <= 9
        ? "sm:grid-cols-2 lg:grid-cols-3"
        : "sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6"

function TaskView() {
  const { task } = Route.useLoaderData()
  const navigate = Route.useNavigate()
  const router = useRouter()
  const entry = (taskId: string) =>
    ({ to: "/log/$taskId", params: { taskId }, search: true }) as const

  return (
    <Viewer
      id={task.id}
      title={modelName(task.model)}
      meta={<TaskState state={task.state} />}
      aside={<TaskFacts />}
      onPreload={(id) => router.preloadRoute(entry(id))}
      onGo={(id) => void navigate({ ...entry(id), replace: true, resetScroll: false })}
      onClosed={() => void navigate({ to: "/log", search: true, resetScroll: false })}
    >
      <TaskOutputs />
    </Viewer>
  )
}

function TaskOutputs() {
  const { task } = Route.useLoaderData()
  const router = useRouter()
  const [refreshing, setRefreshing] = useState(false)
  const refresh = async () => {
    setRefreshing(true)
    await router
      .invalidate({ filter: (match) => match.routeId === Route.id })
      .finally(() => setRefreshing(false))
  }
  const open = isOpen(task.state)
  const waiting = !open ? 0 : task.pendingRuns || (task.outputs.length ? 0 : task.runs)
  const tiles = task.outputs.length + waiting
  const notes = task.outputs.flatMap((output, index) =>
    output.text ? [{ index, text: output.text }] : []
  )
  const gallery = task.outputs
    .filter((output) => !["video", "audio"].includes(mediaOf(output.mime) ?? ""))
    .map((output) => ({ url: output.url, mime: output.mime, alt: task.prompt }))

  useEffect(() => {
    if (!open) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible")
        void router.invalidate({ filter: (match) => match.routeId === Route.id })
    }, 5000)
    return () => window.clearInterval(timer)
  }, [open, router])

  return (
    <div className="flex flex-1 flex-col gap-5 lg:h-full">
      {task.failure && (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertDescription>{task.failure}</AlertDescription>
        </Alert>
      )}

      {task.questions ? (
        <DecisionAnswers questions={task.questions} answers={task.answers} pending={open} />
      ) : tiles === 0 ? (
        !task.failure && (
          <div className="flex flex-1 items-center justify-center">
            <p className="text-sm text-muted-foreground">
              {task.deletedOutputs ? "Files deleted." : "No output delivered."}
            </p>
          </div>
        )
      ) : (
        <div
          className={`grid gap-5 ${
            notes.length > 0 && task.modality === "audio"
              ? "shrink-0"
              : "lg:min-h-0 lg:flex-1 lg:auto-rows-fr"
          } ${columnsOf(tiles)}`}
        >
          {Array.from({ length: tiles }, (_, index) => task.outputs[index]).map((output, index) => {
            const ratio =
              output?.width && output.height ? output.width / output.height : RATIO[task.modality]
            return (
              <FitFrame
                key={index}
                ratio={ratio}
                caption={
                  output && (
                    <OutputCaption output={output} position={tiles > 1 ? index + 1 : undefined} />
                  )
                }
              >
                <GenerationOverlay
                  id={`${task.id}-${index}`}
                  pending={!output}
                  mediaSrc={output?.url}
                  prompt={task.prompt}
                >
                  {output && (
                    <OutputPlayer
                      output={output}
                      alt={task.prompt}
                      gallery={gallery}
                      priority={index === 0}
                    />
                  )}
                </GenerationOverlay>
              </FitFrame>
            )
          })}
        </div>
      )}

      {notes.length > 0 && (
        <div className="flex flex-col gap-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
          {notes.map((note) => (
            <OutputNotes
              key={note.index}
              text={note.text}
              position={notes.length > 1 ? note.index + 1 : undefined}
            />
          ))}
        </div>
      )}

      {open && !task.questions && (
        <div className="flex items-center justify-center gap-3 pt-1">
          <span className="text-xs text-muted-foreground">
            {waiting ? `${runs(waiting)} in progress` : "Saving outputs"}
          </span>
          <Button variant="outline" size="sm" disabled={refreshing} onClick={refresh}>
            {refreshing ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <RefreshCwIcon data-icon="inline-start" />
            )}
            Refresh
          </Button>
        </div>
      )}
    </div>
  )
}

function TaskFacts() {
  const { task, price, clientName, sources } = Route.useLoaderData()
  const model = modelOf(task.model)
  const labels = new Map<string, string>(
    model ? controlsOf(model.params).map((control) => [control.key, control.label]) : []
  )

  return (
    <>
      <PromptFact prompt={task.prompt} />

      {task.references.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <h2 className="text-xs font-medium text-muted-foreground">References</h2>
          <ul className="flex flex-wrap gap-3">
            {task.references.map((reference, index) => (
              <li key={`${index}-${reference.url}`} className="flex w-24 flex-col gap-1">
                <ReferenceMedia url={reference.url} mime={reference.mime} />
                <span className="truncate text-xs text-muted-foreground">
                  {ROLES[reference.role] ?? reference.role}
                </span>
                {sources[reference.url] && (
                  <Link
                    to="/log/$taskId"
                    params={{ taskId: sources[reference.url]! }}
                    search
                    className="text-xs text-primary hover:underline"
                  >
                    Source task
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <Facts title="Details">
        <Row label="Model">
          <ModelLabel id={task.model} />
        </Row>
        {task.runs > 1 && <Row label="Runs">{task.runs}</Row>}
        {task.deletedOutputs ? <Row label="Deleted files">{task.deletedOutputs}</Row> : null}
        <Row label="Client">{clientName ?? "—"}</Row>
        <Row label="Created">
          <LocalTime iso={task.createdAt} />
        </Row>
        <Row label="Finished">{task.finishedAt ? <LocalTime iso={task.finishedAt} /> : "—"}</Row>
      </Facts>

      {Object.keys(task.params).length > 0 && (
        <Facts title="Parameters">
          {Object.entries(task.params).map(([key, value]) => (
            <Row key={key} label={labels.get(key) ?? key}>
              {String(value)}
            </Row>
          ))}
        </Facts>
      )}

      <Facts title="Cost">
        <Row label="Quoted">{usd(task.quoteUsd)}</Row>
        <Row label="Delivered">{usd(task.costUsd)}</Row>
        {task.tokens ? <Row label="Tokens">{task.tokens.toLocaleString()}</Row> : null}
        {task.possiblyBilledRuns ? (
          <Row label="Unconfirmed">
            <span className="text-warning">{runs(task.possiblyBilledRuns)}</span>
          </Row>
        ) : null}
        {price && (
          <Row label="Rate">
            {price.amount} {price.currency} / {price.per}
          </Row>
        )}
      </Facts>

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-4 text-xs text-muted-foreground">
        <span className="min-w-0 truncate font-mono">{task.id}</span>
        <CopyButton text={task.id} label="Copy task ID" />
      </div>
    </>
  )
}

const ROLES: Record<string, string> = {
  reference: "Reference",
  "first-frame": "First frame",
  "last-frame": "Last frame",
  mask: "Mask",
  continue: "Continue",
}

function ReferenceMedia({ url, mime }: { url: string; mime: string }) {
  const [gone, setGone] = useState(false)
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (image.current?.complete && image.current.naturalWidth === 0) setGone(true)
  }, [])
  const box =
    "flex size-24 items-center justify-center overflow-hidden rounded-lg bg-muted border border-border"
  if (gone)
    return (
      <div className={`${box} flex-col gap-1 text-muted-foreground`}>
        <FileQuestionIcon className="size-4" aria-hidden="true" />
        <span className="text-xs">Expired</span>
      </div>
    )
  if (mime === "application/pdf")
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        aria-label="Open reference PDF"
        className={`${box} flex-col gap-1 text-muted-foreground hover:text-foreground`}
      >
        <FileTextIcon className="size-4" aria-hidden="true" />
        <span className="text-xs">PDF</span>
      </a>
    )
  const media = [{ url, mime, alt: "Reference" }]
  if (mime.startsWith("video/"))
    return (
      <MediaPreview media={media} label="Play reference video">
        <video
          src={url}
          muted
          preload="metadata"
          className={`${box} object-cover`}
          onError={() => setGone(true)}
        >
          <track kind="captions" />
        </video>
      </MediaPreview>
    )
  if (mime.startsWith("audio/"))
    return (
      <MediaPreview media={media} label="Play reference audio">
        <div className={`${box} text-muted-foreground`}>
          <MusicIcon className="size-4" aria-hidden="true" />
        </div>
      </MediaPreview>
    )
  return (
    <MediaPreview media={media}>
      <img
        ref={image}
        src={url}
        alt="Reference"
        loading="lazy"
        decoding="async"
        className={`${box} object-cover`}
        onError={() => setGone(true)}
      />
    </MediaPreview>
  )
}
