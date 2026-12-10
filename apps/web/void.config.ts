import { defineConfig } from "void/config"

export default defineConfig({
  worker: {
    compatibility_date: "2026-10-01",
    compatibility_flags: ["nodejs_compat"],
    limits: { cpu_ms: 300_000 },
  },
  cloudflare: {
    name: "void-media-mcp",
    routes: [
      { pattern: "obsura.sweetretry.dev", custom_domain: true },
      { pattern: "obscura.sweetretry.dev", custom_domain: true },
    ],
    placement: { region: "aws:ap-east-1" },
    workers_dev: false,
    preview_urls: true,
    images: { binding: "IMAGES" },
    observability: {
      enabled: true,
      logs: { enabled: true, invocation_logs: true },
      traces: { enabled: true },
    },
  },
})
