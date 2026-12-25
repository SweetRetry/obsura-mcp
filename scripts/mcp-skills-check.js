import { readdirSync, readFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const skillsDir = join(repositoryRoot, "apps/web/src/skills")

const TARGET_LINES = 200
const MAX_LINES = 500
const TARGET_TOKENS = 2000
const MAX_TOKENS = 5000

const CJK_PATTERN =
  /[\u3000-\u303f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]/g

function countLines(text) {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\n$/, "")
  return normalized.length === 0 ? 0 : normalized.split("\n").length
}

function estimateTokens(text) {
  const cjk = text.match(CJK_PATTERN)?.length ?? 0
  const other = text.length - cjk
  return Math.ceil(cjk * 1.5 + other / 4)
}

function main() {
  const files = readdirSync(skillsDir, { recursive: true })
    .filter((file) => file.endsWith(".md"))
    .sort()

  let failed = false

  for (const file of files) {
    const fullPath = join(skillsDir, file)
    const relPath = relative(repositoryRoot, fullPath)
    const content = readFileSync(fullPath, "utf8")
    const lines = countLines(content)
    const tokens = estimateTokens(content)
    const stats = `${lines} lines, ~${tokens} tokens`

    if (lines > MAX_LINES || tokens > MAX_TOKENS) {
      failed = true
      console.error(
        `✗ ${relPath} (${stats}) exceeds hard limit (${MAX_LINES} lines / ${MAX_TOKENS} tokens)`
      )
      continue
    }

    if (lines > TARGET_LINES || tokens > TARGET_TOKENS) {
      console.warn(
        `⚠ ${relPath} (${stats}) exceeds target (${TARGET_LINES} lines / ${TARGET_TOKENS} tokens)`
      )
      continue
    }

    console.log(`✓ ${relPath} (${stats})`)
  }

  if (failed) {
    process.exitCode = 1
  }
}

main()
