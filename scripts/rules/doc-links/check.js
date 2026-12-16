import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const repositoryRoot = resolve(fileURLToPath(new URL("../../..", import.meta.url)))
const VENDORED = /^\.agents\/skills\//
const LINK = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|#)/i

const markdown = execFileSync(
  "git",
  ["ls-files", "--cached", "--others", "--exclude-standard", "*.md"],
  {
    cwd: repositoryRoot,
    encoding: "utf8",
  }
)
  .split("\n")
  .filter((path) => path && !VENDORED.test(path))

const findings = []
for (const path of markdown) {
  const absolute = join(repositoryRoot, path)
  if (!existsSync(absolute)) continue
  readFileSync(absolute, "utf8")
    .split("\n")
    .forEach((line, index) => {
      for (const [, href] of line.matchAll(LINK)) {
        if (EXTERNAL.test(href)) continue
        const target = resolve(dirname(absolute), decodeURI(href.split("#")[0]))
        if (!existsSync(target))
          findings.push(`${path}:${index + 1}: ${href} → ${relative(repositoryRoot, target)}`)
      }
    })
}

if (findings.length) {
  console.error("✗ Docs link to files that do not exist. Fix the link or drop the sentence:\n")
  for (const finding of findings) console.error(`  ${finding}`)
  process.exit(1)
}
console.log(`✓ Every relative link in ${markdown.length} Markdown files resolves`)
