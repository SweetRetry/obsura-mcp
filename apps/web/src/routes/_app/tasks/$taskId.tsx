import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Spinner } from "@workspace/ui/components/spinner"
import { controlsOf, modelOf } from "@workspace/model-providers"
import {
  CircleAlertIcon,
  DownloadIcon,
  FileQuestionIcon,
  FileTextIcon,
  MusicIcon,
  RefreshCwIcon,
} from "lucide-react"
import { motion } from "motion/react"
import { type ReactNode, useEffect, useRef, useState } from "react"

import { ModelLabel } from "@/components/app/model-label"
import { CopyButton } from "@/components/app/copy-button"
import { DecisionAnswers } from "@/components/app/decision-answers"
import { LocalTime } from "@/components/app/local-time"
import { Markdown } from "@/components/app/markdown"
import { MediaPreview } from "@/components/app/media-preview"
import { useTaskList } from "@/components/app/task-list-context"
import { TaskState } from "@/components/app/task-state"
import { isOpen } from "@/lib/task-states"
import { FitFrame } from "@/components/ui/fit-frame"
import { FullScreenView } from "@/components/ui/full-screen-view"
import { GenerationOverlay } from "@/components/ui/generation-overlay"
import { EASE, MODAL_SPRING } from "@/lib/ease"
import { modelName, runs, usd } from "@/lib/format"
import { taskDetail } from "@/server/tasks.functions"

export const Route = createFileRoute("/_app/tasks/$taskId")({
  staleTime: 30_000,
  loader: async ({ params }) => {
    const detail = await taskDetail({ data: { id: params.taskId } })
    if (!detail) throw notFound()
    return detail
  },
  head: () => ({ meta: [{ title: "Generation" }] }),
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
  const { taskIds, readOrigin } = useTaskList()
  const [origin] = useState(readOrigin)
  const [direction, setDirection] = useState<-1 | 0 | 1>(0)
  const index = taskIds.indexOf(task.id)
  const prevId = index > 0 ? taskIds[index - 1] : undefined
  const nextId = index >= 0 && index < taskIds.length - 1 ? taskIds[index + 1] : undefined

  useEffect(() => {
    for (const neighbor of [nextId, prevId]) {
      if (!neighbor) continue
      void router
        .preloadRoute({ to: "/tasks/$taskId", params: { taskId: neighbor }, search: true })
        .catch(() => {})
    }
  }, [nextId, prevId, router])

  const goTo = (id: string, dir: -1 | 1) => {
    setDirection(dir)
    void navigate({ to: "/tasks/$taskId", params: { taskId: id }, search: true, replace: true })
  }

  return (
    <FullScreenView
      title={modelName(task.model)}
      meta={<TaskState state={task.state} />}
      origin={origin}
      positionLabel={
        index >= 0 && taskIds.length > 1 ? `${index + 1} / ${taskIds.length}` : undefined
      }
      onPrev={prevId ? () => goTo(prevId, -1) : undefined}
      onNext={nextId ? () => goTo(nextId, 1) : undefined}
      aside={
        <motion.div
          key={task.id}
          className="flex flex-col gap-6"
          initial={direction === 0 ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: EASE }}
        >
          <TaskFacts />
        </motion.div>
      }
      onClosed={() => void navigate({ to: "/tasks", search: true })}
    >
      <motion.div
        key={task.id}
        className="flex h-full flex-col"
        initial={direction === 0 ? false : { opacity: 0, x: direction * 24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={MODAL_SPRING}
      >
        <TaskOutputs />
      </motion.div>
    </FullScreenView>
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
    .filter((output) => !output.mime.startsWith("video/") && !output.mime.startsWith("audio/"))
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
            <p className="text-sm text-muted-foreground">No output delivered.</p>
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
            const downloadLabel = tiles > 1 ? `Download output ${index + 1}` : "Download"
            const ratio =
              output?.width && output.height ? output.width / output.height : RATIO[task.modality]
            return (
              <FitFrame
                key={index}
                ratio={ratio}
                caption={
                  output && (
                    <>
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {output.width && output.height ? `${output.width}×${output.height}` : null}
                        {output.durationMs ? ` ${(output.durationMs / 1000).toFixed(1)}s` : null}
                      </span>
                      <CopyButton
                        text={output.url}
                        label={tiles > 1 ? `Copy link to output ${index + 1}` : "Copy link"}
                      />
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={downloadLabel}
                        render={
                          <a href={`${output.url}?download`} download aria-label={downloadLabel} />
                        }
                        nativeButton={false}
                      >
                        <DownloadIcon />
                      </Button>
                    </>
                  )
                }
              >
                <GenerationOverlay
                  id={`${task.id}-${index}`}
                  pending={!output}
                  mediaSrc={output?.url}
                  prompt={task.prompt}
                >
                  {!output ? null : output.mime.startsWith("video/") ? (
                    <video src={output.url} controls className="size-full rounded-lg bg-background">
                      <track kind="captions" />
                    </video>
                  ) : output.mime.startsWith("audio/") ? (
                    <div className="flex size-full items-center rounded-lg border border-border/70 bg-card px-4">
                      <audio src={output.url} controls className="w-full">
                        <track kind="captions" />
                      </audio>
                    </div>
                  ) : (
                    <MediaPreview
                      media={gallery}
                      index={gallery.findIndex((item) => item.url === output.url)}
                    >
                      <img
                        src={output.url}
                        alt={task.prompt}
                        decoding="async"
                        fetchPriority={index === 0 ? "high" : undefined}
                        className="size-full rounded-lg object-contain"
                      />
                    </MediaPreview>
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
            <section
              key={note.index}
              className="flex flex-col gap-3 rounded-xl border border-border/70 bg-card p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-medium text-muted-foreground">
                  {notes.length > 1 ? `Output ${note.index + 1} notes` : "Output notes"}
                </h2>
                <CopyButton
                  text={note.text}
                  label={notes.length > 1 ? `Copy output ${note.index + 1} notes` : "Copy notes"}
                />
              </div>
              <Markdown text={note.text} />
            </section>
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
      {task.prompt && (
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-medium text-muted-foreground">Prompt</h2>
            <CopyButton text={task.prompt} label="Copy prompt" />
          </div>
          <div className="rounded-lg border border-border/70 bg-background/60 p-3">
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground">
              {task.prompt}
            </p>
          </div>
        </section>
      )}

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
                    to="/tasks/$taskId"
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

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/60 pt-4 text-xs text-subtle-foreground">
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
    "flex size-24 items-center justify-center overflow-hidden rounded-lg bg-sidebar border border-border/60"
  if (gone)
    return (
      <div className={`${box} flex-col gap-1 text-subtle-foreground`}>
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

function Facts({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 border-t border-border/60 pt-4">
      {title && <h2 className="text-xs font-medium text-muted-foreground">{title}</h2>}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-xs">{children}</dl>
    </section>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right font-medium text-foreground tabular-nums">
        {children}
      </dd>
    </>
  )
}
