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
  h1: ({ children }) => <h1 className="text-xl font-semibold text-balance">{children}</h1>,
  h2: ({ children }) => <h2 className="mt-4 text-base font-semibold">{children}</h2>,
  ul: ({ children }) => <ul className="flex list-disc flex-col gap-2 pl-4">{children}</ul>,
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
    <code className="inline-block rounded-sm bg-muted px-1 font-mono text-xs leading-5">
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="rounded-lg bg-muted p-4 leading-6 whitespace-pre-wrap">{children}</pre>
  ),
  table: ({ children }) => <Table>{children}</Table>,
  thead: ({ children }) => <TableHeader>{children}</TableHeader>,
  tbody: ({ children }) => <TableBody>{children}</TableBody>,
  tr: ({ children }) => <TableRow>{children}</TableRow>,
  th: ({ children }) => <TableHead>{children}</TableHead>,
  td: ({ children }) => <TableCell className="whitespace-normal">{children}</TableCell>,
}

/** Markdown as a reading column, in the interface's own type and tables. */
export function Markdown({ text }: { text: string }) {
  return (
    <article className="flex max-w-3xl flex-col gap-4 text-sm leading-6">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>
        {text}
      </ReactMarkdown>
    </article>
  )
}
