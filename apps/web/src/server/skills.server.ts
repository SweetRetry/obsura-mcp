import {
  memorySkillFiles,
  type SkillCatalog,
  SkillsExtension,
} from "@modelcontextprotocol/server/ext/skills"

const ROOT = "../skills/"

export const skillFiles = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>("../skills/**/*.md", { query: "?raw", import: "default", eager: true })
  ).map(([path, text]) => [path.slice(ROOT.length), text])
)

let catalog: SkillCatalog | undefined

export async function skillCatalog(): Promise<SkillCatalog> {
  catalog ??= await SkillsExtension.load(memorySkillFiles(skillFiles))
  return catalog
}

export const skillIndex = async () =>
  (await skillCatalog()).entries.map(({ frontmatter: { name, description } }) => ({
    name,
    description,
  }))

const FRONTMATTER = /^---\n[\s\S]*?\n---\n+/

export const skillBody = (name: string): string | undefined =>
  Object.hasOwn(skillFiles, `${name}/SKILL.md`)
    ? skillFiles[`${name}/SKILL.md`]!.replace(FRONTMATTER, "")
    : undefined
