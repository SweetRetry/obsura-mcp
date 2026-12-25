import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useId, useMemo, useState } from "react"
import type { CSSProperties, ReactNode, SyntheticEvent } from "react"

import { cn } from "@workspace/ui/lib/utils"

const EASE = [0.25, 0.55, 0.45, 1] as const

const FLOW_A = "oklch(0.81 0.12 252)"
const FLOW_B = "oklch(0.78 0.08 280)"

const FOCAL_PAIRS = [
  ["50% 20%", "50% 80%"],
  ["30% 30%", "70% 70%"],
  ["70% 25%", "30% 75%"],
  ["25% 60%", "75% 40%"],
  ["50% 75%", "50% 25%"],
] as const

type SpinDirection = 1 | -1

interface FlowSpec {
  directionA: SpinDirection
  directionB: SpinDirection
  focalA: string
  focalB: string
  phaseA: number
  phaseB: number
  spinA: number
  spinB: number
}

const flip = (direction: SpinDirection): SpinDirection => (direction === 1 ? -1 : 1)

const toUint32 = (value: number) => (value + 4_294_967_296) % 4_294_967_296

const hashString = (input: string, seed: number) => {
  let hash = toUint32(seed)
  for (let index = 0; index < input.length; index += 1) {
    hash = toUint32(Math.imul(hash, 33) + (input.codePointAt(index) ?? 0))
  }
  return hash
}

const buildFlowSpec = (seed: string): FlowSpec => {
  const phaseA = hashString(seed, 5381) % 360
  const phaseB = (phaseA + 120 + (hashString(seed, 52_711) % 120)) % 360
  const [focalA, focalB] =
    FOCAL_PAIRS[hashString(seed, 104_729) % FOCAL_PAIRS.length] ?? FOCAL_PAIRS[0]
  const directionA: SpinDirection = hashString(seed, 15_485_863) % 2 === 0 ? 1 : -1

  return {
    directionA,
    directionB: flip(directionA),
    focalA,
    focalB,
    phaseA,
    phaseB,
    spinA: 4.5 + (hashString(seed, 32_452_843) % 150) / 100,
    spinB: 6.5 + (hashString(seed, 49_979) % 200) / 100,
  }
}

interface MediaRevealState {
  animate: boolean
  failed: boolean
  mediaSrc?: string
  pending: boolean
  ready: boolean
}

const useMediaReveal = (pending: boolean, mediaSrc?: string) => {
  const [state, setState] = useState<MediaRevealState>({
    animate: pending,
    failed: false,
    mediaSrc,
    pending,
    ready: false,
  })

  if (state.pending !== pending || state.mediaSrc !== mediaSrc) {
    setState({
      animate: pending || (state.animate && (!state.mediaSrc || state.mediaSrc === mediaSrc)),
      failed: state.mediaSrc === mediaSrc && state.failed,
      mediaSrc,
      pending,
      ready: state.mediaSrc === mediaSrc && state.ready,
    })
  }

  const settle = (failed: boolean) => {
    setState((current) =>
      current.mediaSrc === mediaSrc ? { ...current, failed, ready: !failed } : current
    )
  }

  const matches = (target: EventTarget) =>
    (target instanceof HTMLImageElement || target instanceof HTMLMediaElement) &&
    (target.getAttribute("src") === mediaSrc || target.currentSrc === mediaSrc)

  const onLoadCapture = async (event: SyntheticEvent) => {
    const { target } = event
    if (!(target instanceof HTMLImageElement) || !matches(target)) {
      return
    }
    try {
      await target.decode()
      settle(false)
    } catch {
      settle(true)
    }
  }

  const onLoadedDataCapture = (event: SyntheticEvent) => {
    if (matches(event.target)) {
      settle(false)
    }
  }

  const onLoadedMetadataCapture = (event: SyntheticEvent) => {
    if (event.target instanceof HTMLAudioElement && matches(event.target)) {
      settle(false)
    }
  }

  const onErrorCapture = (event: SyntheticEvent) => {
    if (matches(event.target)) {
      settle(true)
    }
  }

  return {
    animate: state.animate,
    failed: state.failed,
    loading: pending || (state.animate && Boolean(mediaSrc) && !state.ready && !state.failed),
    onErrorCapture,
    onLoadCapture,
    onLoadedDataCapture,
    onLoadedMetadataCapture,
  }
}

const Flow = ({ reducedMotion, spec }: { reducedMotion: boolean; spec: FlowSpec }) => {
  const endA = spec.phaseA + 360 * spec.directionA
  const endB = spec.phaseB + 360 * spec.directionB

  return (
    <>
      <motion.div
        animate={{ rotate: reducedMotion ? spec.phaseA : endA }}
        className="absolute top-1/2 left-1/2 aspect-square w-[140%] -translate-x-1/2 -translate-y-1/2 rounded-full"
        initial={{ rotate: spec.phaseA }}
        style={{
          background: `radial-gradient(circle at ${spec.focalA}, ${FLOW_A} 0%, transparent 45%)`,
          mixBlendMode: "multiply",
        }}
        transition={{
          duration: spec.spinA,
          ease: "linear",
          repeat: reducedMotion ? 0 : Number.POSITIVE_INFINITY,
        }}
      />
      <motion.div
        animate={{ rotate: reducedMotion ? spec.phaseB : endB }}
        className="absolute top-1/2 left-1/2 aspect-square w-[140%] -translate-x-1/2 -translate-y-1/2 rounded-full"
        initial={{ rotate: spec.phaseB }}
        style={{
          background: `radial-gradient(circle at ${spec.focalB}, ${FLOW_B} 0%, transparent 45%)`,
          mixBlendMode: "multiply",
        }}
        transition={{
          duration: spec.spinB,
          ease: "linear",
          repeat: reducedMotion ? 0 : Number.POSITIVE_INFINITY,
        }}
      />
    </>
  )
}

export interface GenerationOverlayProps {
  children?: ReactNode
  className?: string
  failureLabel?: string
  id?: string
  seed?: string | number
  mediaSrc?: string
  overlay?: ReactNode
  pending: boolean
  prompt?: string | null
  style?: CSSProperties
}

export const GenerationOverlay = ({
  children,
  className,
  failureLabel = "Media failed to load",
  id,
  mediaSrc,
  overlay,
  pending,
  prompt,
  seed,
  style,
}: GenerationOverlayProps) => {
  const reducedMotion = useReducedMotion()
  const fallbackId = useId()
  const { animate, failed, loading, ...events } = useMediaReveal(pending, mediaSrc)
  const seedKey = String(seed ?? id ?? fallbackId)
  const flow = useMemo(() => buildFlowSpec(seedKey), [seedKey])
  const duration = (seconds: number) => (reducedMotion ? 0 : seconds)

  return (
    <motion.div
      {...events}
      aria-busy={loading}
      className={cn("relative isolate h-full w-full min-w-0 overflow-hidden rounded-lg", className)}
      style={style}
    >
      <motion.div
        animate={{
          filter: loading && !reducedMotion ? "blur(6px)" : "blur(0px)",
          opacity: loading ? 0 : 1,
        }}
        className="relative h-full w-full"
        inert={loading}
        initial={false}
        transition={{
          filter: { duration: animate ? duration(1.6) : 0, ease: EASE },
          opacity: { duration: animate ? duration(1.4) : 0, ease: EASE },
        }}
      >
        {children}
      </motion.div>

      <AnimatePresence>
        {loading ? (
          <motion.div
            animate={{ opacity: 1 }}
            className="pointer-events-none absolute inset-0 bg-muted"
            exit={{
              opacity: 0,
              transition: { duration: duration(1.1), ease: EASE },
            }}
            initial={{ opacity: reducedMotion ? 1 : 0 }}
            key="base"
            transition={{ duration: duration(0.9), ease: EASE }}
          >
            <div className="h-full w-full animate-pulse bg-accent motion-reduce:animate-none" />
          </motion.div>
        ) : null}

        {loading ? (
          <motion.div
            animate={{ opacity: 1 }}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            exit={{
              opacity: 0,
              transition: { duration: duration(1.8), ease: EASE },
            }}
            initial={{ opacity: reducedMotion ? 1 : 0 }}
            key="glow"
            style={{ filter: "blur(24px)" }}
            transition={{ duration: duration(0.9), ease: EASE }}
          >
            <Flow reducedMotion={Boolean(reducedMotion)} spec={flow} />
          </motion.div>
        ) : null}

        {loading && prompt ? (
          <motion.div
            animate={{ opacity: 1 }}
            className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-background/85 via-background/35 to-transparent px-4 pt-12 pb-4"
            exit={{
              opacity: 0,
              transition: { duration: duration(0.7), ease: EASE },
            }}
            initial={{ opacity: reducedMotion ? 1 : 0 }}
            key="prompt"
            transition={{ duration: duration(0.9), ease: EASE }}
          >
            <p className="truncate text-foreground/85 text-xs" title={prompt}>
              {prompt}
            </p>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {failed ? (
        <div
          className="absolute inset-x-0 bottom-0 bg-background/85 p-4 text-destructive text-xs"
          role="alert"
        >
          {failureLabel}
        </div>
      ) : null}

      {overlay}
    </motion.div>
  )
}
