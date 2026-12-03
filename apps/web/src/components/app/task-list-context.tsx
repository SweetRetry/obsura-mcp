import { createContext, type ReactNode, useCallback, useContext, useRef } from "react"

export type LaunchOrigin = { dx: number; dy: number }

type TaskListContextValue = {
  taskIds: string[]
  captureOrigin: (element: HTMLElement | null) => void
  readOrigin: () => LaunchOrigin
}

const ZERO: LaunchOrigin = { dx: 0, dy: 0 }

const TaskListContext = createContext<TaskListContextValue>({
  taskIds: [],
  captureOrigin: () => {},
  readOrigin: () => ZERO,
})

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value))

export function TaskListProvider({
  taskIds,
  children,
}: {
  taskIds: string[]
  children: ReactNode
}) {
  const origin = useRef<LaunchOrigin>(ZERO)

  const captureOrigin = useCallback((element: HTMLElement | null) => {
    if (!element || typeof window === "undefined") {
      origin.current = ZERO
      return
    }
    const rect = element.getBoundingClientRect()
    const cx = rect.left + rect.width / 2 - window.innerWidth / 2
    const cy = rect.top + rect.height / 2 - window.innerHeight / 2
    origin.current = {
      dx: clamp(cx * 0.14, 56),
      dy: clamp(cy * 0.14, 44),
    }
  }, [])

  const readOrigin = useCallback(() => origin.current, [])

  return (
    <TaskListContext.Provider value={{ taskIds, captureOrigin, readOrigin }}>
      {children}
    </TaskListContext.Provider>
  )
}

export function useTaskList() {
  return useContext(TaskListContext)
}
