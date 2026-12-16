import type { Answers, Questions } from "@workspace/model-providers"
import { Badge } from "@workspace/ui/components/badge"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { type CSSProperties, Fragment } from "react"

import { CopyButton } from "@/components/app/copy-button"

type Question = Questions[string]
type Answer = Answers[string]
type Row = { label: string; hint?: string; p: number; top: boolean }

const TYPE_LABEL = { noul: "Yes / no", choice: "Choice", score: "Score" } as const

const percent = (p: number) => `${(p * 100).toFixed(p >= 0.995 || p < 0.1 ? 1 : 0)}%`

function rowsOf(question: Question, answer: Answer): Row[] {
  if (answer.type === "noul")
    return [
      { label: "Yes", p: answer.noul, top: answer.noul >= 0.5 },
      { label: "No", p: 1 - answer.noul, top: answer.noul < 0.5 },
    ]
  if (answer.type === "choice") {
    const hints = question.type === "choice" ? question.criteria : {}
    return Object.entries(answer.probabilities)
      .sort(([, a], [, b]) => b - a)
      .map(([key, p]) => ({
        label: key,
        hint: hints[key] || undefined,
        p,
        top: key === answer.choice,
      }))
  }
  const top = Math.round(answer.score)
  return Object.entries(answer.probabilities)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([index, p]) => ({
      label: answer.legend[index] ?? index,
      p,
      top: Number(index) === top,
    }))
}

function verdictOf(answer: Answer) {
  if (answer.type === "noul") return answer.noul >= 0.5 ? "Yes" : "No"
  if (answer.type === "choice") return answer.choice
  const levels = Object.keys(answer.legend).length
  return `${answer.score.toFixed(2)} of ${levels - 1}`
}

function Distribution({ rows }: { rows: Row[] }) {
  return (
    <dl className="grid grid-cols-[fit-content(40%)_minmax(0,1fr)_3.5rem] items-center gap-x-3 gap-y-2 text-xs">
      {rows.map((row) => (
        <Fragment key={row.label}>
          <dt
            title={row.hint}
            className={`truncate ${row.top ? "font-medium text-foreground" : "text-muted-foreground"}`}
          >
            {row.label}
          </dt>
          <dd className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className={`h-full w-(--share) rounded-full ${row.top ? "bg-primary" : "bg-muted-foreground/40"}`}
              style={{ "--share": `${row.p * 100}%` } as CSSProperties}
            />
          </dd>
          <dd className="text-right text-muted-foreground tabular-nums">{percent(row.p)}</dd>
        </Fragment>
      ))}
    </dl>
  )
}

export function DecisionAnswers({
  questions,
  answers,
  pending,
}: {
  questions: Questions
  answers: Answers | null
  pending: boolean
}) {
  return (
    <div className="flex flex-col gap-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
      {answers && (
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-medium text-muted-foreground">Answers</h2>
          <CopyButton text={JSON.stringify(answers, null, 2)} label="Copy answers as JSON" />
        </div>
      )}
      {Object.entries(questions).map(([key, question]) => {
        const answer = answers?.[key]
        return (
          <section
            key={key}
            className="flex flex-col gap-4 rounded-xl border border-border/70 bg-card p-5"
          >
            <header className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="font-mono text-xs text-muted-foreground">{key}</span>
                <p className="text-sm leading-relaxed text-foreground">{question.instructions}</p>
              </div>
              <Badge variant="outline">{TYPE_LABEL[question.type]}</Badge>
            </header>
            {answer ? (
              <>
                <p className="text-base font-medium text-foreground tabular-nums">
                  {verdictOf(answer)}
                </p>
                <Distribution rows={rowsOf(question, answer)} />
                <p className="text-xs text-muted-foreground tabular-nums">
                  Confidence {percent(answer.confidence)}
                </p>
              </>
            ) : pending ? (
              <div className="flex flex-col gap-2" aria-label="Deciding">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-1.5 w-full" />
                <Skeleton className="h-1.5 w-2/3" />
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No answer.</p>
            )}
          </section>
        )
      })}
    </div>
  )
}
