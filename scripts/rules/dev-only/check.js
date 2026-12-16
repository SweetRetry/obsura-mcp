import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const repositoryRoot = resolve(fileURLToPath(new URL("../../..", import.meta.url)))
const bundle = join(repositoryRoot, "apps/web/.cloudflare/output")
const DEV_ONLY = ["dev-sign-in", "testUtils", "test-utils"]

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) yield* files(path)
    else if (/\.(m?js)$/.test(name)) yield path
  }
}

if (!existsSync(bundle)) {
  console.error("✗ No production bundle. Run pnpm build first.")
  process.exit(1)
}

const findings = []
for (const path of files(bundle)) {
  const text = readFileSync(path, "utf8")
  for (const marker of DEV_ONLY)
    if (text.includes(marker)) findings.push(`${relative(repositoryRoot, path)}: ${marker}`)
}

if (findings.length) {
  console.error("✗ Dev-only sign-in code reached the production bundle:\n")
  for (const finding of findings) console.error(`  ${finding}`)
  process.exit(1)
}
console.log("✓ The production bundle carries no dev-only sign-in code")
