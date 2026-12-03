import tailwindcss from "@tailwindcss/vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { voidPlugin } from "void"

export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [voidPlugin(), tanstackStart(), react(), tailwindcss()],
})
