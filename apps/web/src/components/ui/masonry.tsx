import { type CSSProperties, type ReactNode, useMemo } from "react"

const COLUMN_COUNTS = [2, 3, 4] as const
const MIN_RATIO = 0.5
const MAX_RATIO = 2.4
const GAP_SHARE = 0.04

type Column = { height: number; count: number }
type Variables = Record<`--${string}`, string | number>

const heightOf = ({ height, count }: Column) =>
  `calc(${height} * var(--w) + ${Math.max(count - 1, 0)} * var(--gap))`

function place(ratios: number[], count: number) {
  const columns: Column[] = Array.from({ length: count }, () => ({ height: 0, count: 0 }))
  const reach = (column: Column) => column.height + column.count * GAP_SHARE
  const spots = ratios.map((ratio) => {
    const x = columns.reduce(
      (best, column, index) => (reach(column) < reach(columns[best]!) - 0.001 ? index : best),
      0
    )
    const column = columns[x]!
    const spot: Variables = {
      [`--x${count}`]: x,
      [`--h${count}`]: column.height,
      [`--n${count}`]: column.count,
    }
    column.height += 1 / ratio
    column.count += 1
    return spot
  })
  return { spots, height: { [`--height${count}`]: `max(${columns.map(heightOf).join(", ")})` } }
}

export function Masonry<Item extends { id: string }>({
  items,
  ratioOf,
  children,
}: {
  items: Item[]
  ratioOf: (item: Item) => number
  children: (item: Item, index: number) => ReactNode
}) {
  const { ratios, layouts } = useMemo(() => {
    const ratios = items.map((item) => Math.min(Math.max(ratioOf(item), MIN_RATIO), MAX_RATIO))
    return { ratios, layouts: COLUMN_COUNTS.map((count) => place(ratios, count)) }
  }, [items, ratioOf])

  return (
    <div className="@container">
      <ul
        className="relative [--cols:2] [--gap:0.5rem] [--height:var(--height2)] @xl:[--cols:3] @xl:[--gap:1rem] @xl:[--height:var(--height3)] @6xl:[--cols:4] @6xl:[--height:var(--height4)]"
        style={
          {
            ...Object.assign({}, ...layouts.map((layout) => layout.height)),
            "--w": "calc((100cqw - (var(--cols) - 1) * var(--gap)) / var(--cols))",
            height: "var(--height)",
          } as CSSProperties
        }
      >
        {items.map((item, index) => (
          <li
            key={item.id}
            className="absolute [--h:var(--h2)] [--n:var(--n2)] [--x:var(--x2)] @xl:[--h:var(--h3)] @xl:[--n:var(--n3)] @xl:[--x:var(--x3)] @6xl:[--h:var(--h4)] @6xl:[--n:var(--n4)] @6xl:[--x:var(--x4)]"
            style={
              {
                ...Object.assign({}, ...layouts.map((layout) => layout.spots[index])),
                width: "var(--w)",
                aspectRatio: ratios[index],
                left: "calc(var(--x) * (var(--w) + var(--gap)))",
                top: "calc(var(--h) * var(--w) + var(--n) * var(--gap))",
              } as CSSProperties
            }
          >
            {children(item, index)}
          </li>
        ))}
      </ul>
    </div>
  )
}
