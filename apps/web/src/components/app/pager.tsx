import { Input } from "@workspace/ui/components/input"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@workspace/ui/components/pagination"
import { cloneElement, type ReactElement } from "react"

const SLOTS = 7

type Slot = number | "gap-start" | "gap-end"

function slotsOf(page: number, pages: number): Slot[] {
  const run = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => from + i)
  if (pages <= SLOTS) return run(1, pages)
  if (page <= 4) return [...run(1, 5), "gap-end", pages]
  if (page >= pages - 3) return [1, "gap-start", ...run(pages - 4, pages)]
  return [1, "gap-start", page - 1, page, page + 1, "gap-end", pages]
}

export function Pager({
  page,
  pages,
  link,
  onJump,
}: {
  page: number
  pages: number
  link: (page: number) => ReactElement<Record<string, unknown>>
  onJump: (page: number) => void
}) {
  const edge = (target: number, disabled: boolean) => ({
    "aria-disabled": disabled || undefined,
    render: cloneElement(link(Math.min(Math.max(target, 1), pages)), { disabled }),
  })

  return (
    <Pagination>
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious {...edge(page - 1, page <= 1)} />
        </PaginationItem>
        {slotsOf(page, pages).map((slot) =>
          typeof slot === "number" ? (
            <PaginationItem key={slot}>
              <PaginationLink isActive={slot === page} render={link(slot)}>
                {slot}
              </PaginationLink>
            </PaginationItem>
          ) : (
            <PaginationItem key={slot}>
              <PaginationEllipsis />
            </PaginationItem>
          )
        )}
        <PaginationItem>
          <PaginationNext {...edge(page + 1, page >= pages)} />
        </PaginationItem>
        {pages > SLOTS && (
          <PaginationItem className="ml-2">
            <form
              onSubmit={(event) => {
                event.preventDefault()
                const form = event.currentTarget
                const target = Number.parseInt(String(new FormData(form).get("page") ?? ""), 10)
                form.reset()
                if (Number.isInteger(target)) onJump(Math.min(Math.max(target, 1), pages))
              }}
            >
              <Input
                name="page"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                placeholder="Go to"
                aria-label={`Go to page, 1 to ${pages}`}
                className="w-18"
              />
            </form>
          </PaginationItem>
        )}
      </PaginationContent>
    </Pagination>
  )
}
