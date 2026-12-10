import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const repositoryRoot = resolve(fileURLToPath(new URL("../../..", import.meta.url)))
const scope = join(repositoryRoot, "apps/web/src/server/generation")
const WHOLE_BODY = /\.(text|json|arrayBuffer|blob|bytes)\(\s*\)/g

function* sources(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) yield* sources(path)
    else if (/\.tsx?$/.test(name)) yield path
  }
}

const findings = []
for (const path of sources(scope)) {
  readFileSync(path, "utf8")
    .split("\n")
    .forEach((line, index) => {
      for (const match of line.matchAll(WHOLE_BODY))
        findings.push(`${relative(repositoryRoot, path)}:${index + 1}: ${match[0]}`)
    })
}

if (findings.length) {
  console.error(
    "✗ Media must stream: a Worker isolate has 128 MB, shared by every request it serves.\n" +
      "  Read provider answers with readJson, outputs with openOutput, and anything else with boundedBytes.\n"
  )
  for (const finding of findings) console.error(`  ${finding}`)
  process.exit(1)
}
console.log("✓ Generation code streams every body")
