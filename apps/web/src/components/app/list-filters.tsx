import { Button } from "@workspace/ui/components/button"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@workspace/ui/components/input-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { SearchIcon, XIcon } from "lucide-react"

import { ModelLabel } from "@/components/app/model-label"

export const ALL = "all"

export const pageParam = (page: number) => (page > 1 ? page : undefined)

export function SearchFilter({
  value,
  label,
  onChange,
}: {
  value: string | undefined
  label: string
  onChange: (value: string | undefined) => void
}) {
  return (
    <form
      className="w-full sm:w-64 lg:w-72"
      onSubmit={(event) => {
        event.preventDefault()
        const q = String(new FormData(event.currentTarget).get("q") ?? "").trim()
        onChange(q || undefined)
      }}
    >
      <InputGroup>
        <InputGroupAddon>
          <SearchIcon />
        </InputGroupAddon>
        <InputGroupInput
          name="q"
          key={value}
          defaultValue={value}
          placeholder={label}
          aria-label={label}
        />
        {value && (
          <InputGroupAddon align="inline-end">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Clear search"
              onClick={() => onChange(undefined)}
            >
              <XIcon />
            </Button>
          </InputGroupAddon>
        )}
      </InputGroup>
    </form>
  )
}

export function ModelFilter({
  value,
  models,
  onChange,
}: {
  value: string | undefined
  models: string[]
  onChange: (value: string | undefined) => void
}) {
  return (
    <Select
      value={value ?? ALL}
      onValueChange={(next) => onChange(next === ALL ? undefined : String(next))}
    >
      <SelectTrigger aria-label="Model" className="w-44">
        <SelectValue>
          {(id: string) => (id === ALL ? "All models" : <ModelLabel id={id} />)}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>All models</SelectItem>
        {models.map((model) => (
          <SelectItem key={model} value={model}>
            <ModelLabel id={model} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
