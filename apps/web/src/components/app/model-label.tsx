import alibaba from "@lobehub/icons-static-svg/icons/alibaba.svg?url"
import bytedance from "@lobehub/icons-static-svg/icons/bytedance.svg?url"
import google from "@lobehub/icons-static-svg/icons/google.svg?url"
import kling from "@lobehub/icons-static-svg/icons/kling.svg?url"
import midjourney from "@lobehub/icons-static-svg/icons/midjourney.svg?url"
import minimax from "@lobehub/icons-static-svg/icons/minimax.svg?url"
import openai from "@lobehub/icons-static-svg/icons/openai.svg?url"
import suno from "@lobehub/icons-static-svg/icons/suno.svg?url"
import { type Maker, modelOf } from "@workspace/model-providers"
import { cn } from "@workspace/ui/lib/utils"
import type { CSSProperties } from "react"

import { modelName } from "@/lib/format"

export const MAKERS: Record<Maker, { name: string; logo: string }> = {
  openai: { name: "OpenAI", logo: openai },
  google: { name: "Google", logo: google },
  midjourney: { name: "Midjourney", logo: midjourney },
  minimax: { name: "MiniMax", logo: minimax },
  suno: { name: "Suno", logo: suno },
  bytedance: { name: "ByteDance", logo: bytedance },
  alibaba: { name: "Alibaba", logo: alibaba },
  kuaishou: { name: "Kuaishou", logo: kling },
}

export function ModelLogo({ maker, className }: { maker: Maker; className?: string }) {
  const { name, logo } = MAKERS[maker]
  return (
    <span
      aria-hidden="true"
      title={name}
      className={cn(
        "inline-block size-3.5 shrink-0 bg-current mask-(--logo) mask-contain mask-center mask-no-repeat",
        className
      )}
      style={{ "--logo": `url("${logo}")` } as CSSProperties}
    />
  )
}

export function ModelLabel({ id, className }: { id: string; className?: string }) {
  const model = modelOf(id)
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      {model && <ModelLogo maker={model.maker} />}
      <span className="truncate">{modelName(id)}</span>
    </span>
  )
}
