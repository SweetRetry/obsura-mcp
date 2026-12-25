import characterSheet from "../guides/character-sheet.md?raw"

export const assetGuides = [
  {
    id: "character-sheet",
    name: "Character sheet",
    about: "a character asset with a large main view plus front, side and back full-body views",
    text: characterSheet,
  },
] as const

export const assetGuideOf = (id: string) => assetGuides.find((guide) => guide.id === id)
