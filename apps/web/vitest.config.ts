import { defineConfig } from "vite-plus"

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: { name: "web", environment: "node" },
})
