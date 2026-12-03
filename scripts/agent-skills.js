import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..")

const LOCK = ".agents/skills/skills-lock.json"

const SKILLS = [
  { target: ".agents/skills/void", package: "apps/web/node_modules/void/skills/void" },
  {
    target: ".agents/skills/sweet-mode",
    repo: "https://github.com/SweetRetry/retry-kit",
    path: "skills/web-design/sweet-mode",
  },
]

function listFiles(directory) {
  if (!existsSync(directory)) {
    return []
  }

  return readdirSync(directory, { recursive: true })
    .filter((file) => statSync(join(directory, file)).isFile())
    .sort()
}

function hashDirectory(directory) {
  const hash = createHash("sha256")

  for (const file of listFiles(directory)) {
    const content = readFileSync(join(directory, file), "utf8").replace(/\r\n/g, "\n")
    hash.update(`${file}\0${content}\0`)
  }

  return hash.digest("hex")
}

function diffDirectories(target, source) {
  const targetFiles = new Set(listFiles(target))
  const changes = []

  for (const file of listFiles(source)) {
    if (!targetFiles.delete(file)) {
      changes.push(`A ${file}`)
    } else if (!readFileSync(join(source, file)).equals(readFileSync(join(target, file)))) {
      changes.push(`M ${file}`)
    }
  }

  for (const file of targetFiles) {
    changes.push(`D ${file}`)
  }

  return changes
}

function readLock() {
  const path = join(repositoryRoot, LOCK)

  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {}
}

function replaceWith(target, source) {
  rmSync(target, { recursive: true, force: true })
  cpSync(source, target, { recursive: true })
}

function checkSkill(skill, lock) {
  const target = join(repositoryRoot, skill.target)

  if (existsSync(target) && lstatSync(target).isSymbolicLink()) {
    return ["L a symlink, not a copy"]
  }

  if (skill.package) {
    const source = join(repositoryRoot, skill.package)

    if (!existsSync(source)) {
      console.error(`✗ ${skill.package} is missing. Run pnpm install first.`)
      process.exit(1)
    }

    return diffDirectories(target, source)
  }

  const locked = lock[skill.target]

  if (!locked) {
    return [`missing from ${LOCK}`]
  }

  return hashDirectory(target) === locked.hash ? [] : [`edited since ${locked.commit.slice(0, 7)}`]
}

function updateSkill(skill, lock) {
  const target = join(repositoryRoot, skill.target)

  if (skill.package) {
    replaceWith(target, join(repositoryRoot, skill.package))
    return skill.package
  }

  const clone = mkdtempSync(join(tmpdir(), "agent-skill-"))

  try {
    execFileSync("git", ["clone", "--quiet", "--depth", "1", skill.repo, clone])
    const commit = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: clone,
      encoding: "utf8",
    }).trim()
    replaceWith(target, join(clone, skill.path))
    lock[skill.target] = { repo: skill.repo, path: skill.path, commit, hash: hashDirectory(target) }

    return `${skill.repo}/tree/${commit.slice(0, 7)}/${skill.path}`
  } finally {
    rmSync(clone, { recursive: true, force: true })
  }
}

function main() {
  const lock = readLock()

  if (process.argv.includes("--update")) {
    for (const skill of SKILLS) {
      console.log(`✓ Rewrote ${skill.target} from ${updateSkill(skill, lock)}`)
    }

    writeFileSync(join(repositoryRoot, LOCK), `${JSON.stringify(lock, null, 2)}\n`, "utf8")
    return
  }

  let drifted = false

  for (const skill of SKILLS) {
    const changes = checkSkill(skill, lock)

    if (changes.length === 0) {
      console.log(`✓ ${skill.target} matches its source`)
      continue
    }

    drifted = true
    console.log(`✗ ${skill.target} drifted from its source\n`)

    for (const change of changes) {
      console.log(`  ${change}`)
    }

    console.log()
  }

  if (drifted) {
    console.log("These copies are not edited here. Change the skill at its source, then run")
    console.log("pnpm skills:update and commit the copy. Undo a local edit with git checkout.")
    process.exitCode = 1
  }
}

main()
