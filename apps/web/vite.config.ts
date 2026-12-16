import tailwindcss from "@tailwindcss/vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"
import { voidPlugin } from "void"

const authPortOf = (mode: string) => {
  const url = loadEnv(mode, import.meta.dirname, "").BETTER_AUTH_URL
  return url ? Number(new URL(url).port) || undefined : undefined
}

export default defineConfig(({ mode }) => {
  const port = authPortOf(mode)
  return {
    resolve: { tsconfigPaths: true },
    server: { port, strictPort: port !== undefined },
    plugins: [voidPlugin(), tanstackStart(), react(), tailwindcss()],
  }
})
