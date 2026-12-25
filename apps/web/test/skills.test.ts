import { memorySkillFiles, SkillsExtension } from "@modelcontextprotocol/server/ext/skills"
import { models } from "@workspace/model-providers"
import { describe, expect, test } from "vite-plus/test"

import { skillBody, skillFiles, skillIndex } from "../src/server/skills.server"

describe("skills", () => {
  test("are all valid, since the server leaves an invalid one out without failing", async () => {
    const { entries } = await SkillsExtension.load(memorySkillFiles(skillFiles), { strict: true })
    expect(entries.map((entry) => entry.uri)).toContain("skill://character-sheet/SKILL.md")
  })

  test("include every skill a model names", async () => {
    const served = (await skillIndex()).map((skill) => skill.name)
    const named = models.flatMap((model) => model.skill ?? [])
    expect(named.filter((name) => !served.includes(name))).toEqual([])
    expect(named).toContain("nano-banana-3")
  })

  test("show their text without the frontmatter", () => {
    expect(skillBody("character-sheet")).toMatch(/^# Character sheet/)
    expect(skillBody("nope")).toBeUndefined()
  })
})
