import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"

const COMPONENTS: Components = {
  h1: ({ children }) => (
    <h1 className="text-xl font-semibold tracking-tight text-balance">{children}</h1>
  ),
  h2: ({ children }) => <h2 className="mt-4 text-base font-semibold">{children}</h2>,
  h3: ({ children }) => <h3 className="mt-2 text-sm font-medium text-foreground">{children}</h3>,
  p: ({ children }) => <p className="text-sm leading-relaxed text-muted-foreground">{children}</p>,
  blockquote: ({ children }) => (
    <blockquote className="flex flex-col gap-2 border-l-2 border-border pl-3 text-sm text-muted-foreground">
      {children}
    </blockquote>
  ),
  ul: ({ children }) => (
    <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-muted-foreground">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-muted-foreground">
      {children}
    </ol>
  ),
  strong: ({ children }) => <strong className="font-medium text-foreground">{children}</strong>,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="break-words text-primary hover:underline"
    >
      {children}
    </a>
  ),
  code: ({ children }) => (
    <code className="inline-block rounded-sm bg-surface-2 px-1.5 py-0.5 font-mono text-xs text-foreground">
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="overflow-x-auto rounded-lg border border-border/70 bg-sidebar p-4 font-mono text-xs leading-6 whitespace-pre-wrap text-foreground">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="overflow-hidden rounded-lg border border-border/70">
      <Table>{children}</Table>
    </div>
  ),
  thead: ({ children }) => <TableHeader>{children}</TableHeader>,
  tbody: ({ children }) => <TableBody>{children}</TableBody>,
  tr: ({ children }) => <TableRow>{children}</TableRow>,
  th: ({ children }) => <TableHead>{children}</TableHead>,
  td: ({ children }) => <TableCell className="whitespace-normal">{children}</TableCell>,
}

export function Markdown({ text }: { text: string }) {
  return (
    <article className="flex flex-col gap-4 text-sm leading-6">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>
        {text}
      </ReactMarkdown>
    </article>
  )
}
