import type { ReactNode } from "react"

import { CopyButton } from "@/components/app/copy-button"

export function PromptFact({ prompt }: { prompt: string }) {
  if (!prompt) return null
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-medium text-muted-foreground">Prompt</h2>
        <CopyButton text={prompt} label="Copy prompt" />
      </div>
      <div className="rounded-lg border border-border/70 bg-background/60 p-3">
        <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground">{prompt}</p>
      </div>
    </section>
  )
}

export function Facts({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 border-t border-border/60 pt-4">
      {title && <h2 className="text-xs font-medium text-muted-foreground">{title}</h2>}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-xs">{children}</dl>
    </section>
  )
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right font-medium text-foreground tabular-nums">
        {children}
      </dd>
    </>
  )
}
