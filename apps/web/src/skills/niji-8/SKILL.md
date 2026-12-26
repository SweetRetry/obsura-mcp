---
name: niji-8
description: How to prompt Niji 8 for anime, manga and Eastern illustration, and which parameters it takes or refuses. Use before running Niji 8.
---

# Niji 8 prompt guide

Checked 2026-12-16 against the official Midjourney docs and on the live channel. Follow this guide over what you remember about Niji: parameters from older versions fail or misbehave on Niji 8.

## Which Midjourney model

- **Niji 8** is for anime, manga and Eastern illustration, character art and simple multi-panel comic pages.
- **Midjourney V9** is for everything else, including 3D anime and game CG, and for any image that needs long text in it, a long prompt or `--thinking`.
- Each model sets its own version. A prompt with `--v`, `--version` or `--niji` is refused: pick the other model instead.

## Version

- Niji 8 is the newest Niji model, launched 2026-11-24 by Midjourney with Spellbrush. The server adds `--niji 8` to every prompt.
- It follows prompts closely and handles spatial relationships well, so it can lay out a simple multi-panel comic page.
- The same prompt won't always give the same character, and shorter prompts give more variety than longer ones.

## How a prompt is built

- This model has no controls. Everything goes in `prompt`, and `params` must stay empty.
- Parameters go at the very end, after all prompt text. One space before `--`, and no punctuation after a value.
- `references` become inspiration images, which Midjourney used to call image prompts: the server puts their URLs at the start of the prompt. An inspiration image needs text with it, or a second image.
- Images for `--sref` are not `references`. Write their URLs in `prompt`, after the flag, separated by spaces.
- Image URLs must be public and end in `.png`, `.jpg`, `.jpeg`, `.webp` or `.gif`.
- One run returns four images. Ask for more with `runs`, never with `--repeat`.

## Writing the text

- Describe the image; do not address the model. Write "a fox spirit in a moonlit bamboo forest, ink wash", not "draw me a fox spirit".
- Name the character, pose, framing and setting that matter, plus the look: cel shading, watercolor, ink, line art, manga panel.
- For a comic page, say how many panels and what happens in each.
- Use specific words and exact counts: "two girls", not "girls".
- Say what should be there. Put exclusions in `--no`.

## Parameters

| Flag               | Values                             | Default | Effect                                                                          |
| :----------------- | :--------------------------------- | :------ | :------------------------------------------------------------------------------ |
| `--ar`             | `W:H` in whole numbers, up to 14:1 | 1:1     | Aspect ratio. With `--hd` the limit is 4:1.                                     |
| `--stylize`, `--s` | 0 to 1000                          | 100     | How much of Midjourney's own aesthetic is applied. Lower follows the prompt.    |
| `--chaos`, `--c`   | 0 to 100                           | 0       | How much the four images differ from each other.                                |
| `--weird`, `--w`   | 0 to 3000                          | 0       | Unconventional results. Weakens `--seed`.                                       |
| `--raw`            | flag                               | off     | Removes default styling, for closer prompt adherence. Not `--style raw`.        |
| `--no`             | words, comma-separated             | none    | Excludes things. Each word is read alone: `--no modern clothing` bans clothing. |
| `--seed`           | 0 to 4294967295                    | random  | Fixes the starting noise, so a repeat is near identical.                        |
| `--tile`           | flag                               | off     | A seamless pattern that repeats both ways.                                      |
| `--hd`, `--sd`     | flag                               | `--sd`  | At 1:1, `--sd` is 1024px square and `--hd` 2048px.                              |
| `--sref`           | image URLs, style codes, `random`  | none    | Style reference. Needs a text prompt. Keep that text simple.                    |
| `--sw`             | 0 to 1000                          | 100     | Strength of `--sref`.                                                           |
| `--iw`             | 0 to 2                             | 1       | Weight of the inspiration images against the text.                              |
| `--profile`, `--p` | bare, or a profile or moodboard ID | off     | Personalization. Use only when the user gives an ID.                            |

## The Edit Model

- Midjourney documents `--edit` with up to four image URLs: the text becomes an instruction applied to those images.
- **It does not work through this server.** Tested 2026-12-16 with `--edit <url> --niji 8`: the task succeeds, but the image after `--edit` is ignored and the result is a fresh image from the text alone. Do not use it, and tell the user when they ask for an edit of an existing image. Another model with the `image-edit` capability in `list_models` can do that.

## Not in Niji 8

These fail or do nothing on Niji 8. Do not write them.

| Old habit                   | On Niji 8                                          |
| :-------------------------- | :------------------------------------------------- |
| `--oref`, `--ow`            | Unsupported. No replacement here.                  |
| `--cref`, `--cw`            | Unsupported. No replacement here.                  |
| `--q`, `--quality`          | Unsupported. Resolution is `--hd` or `--sd`.       |
| `--style raw`               | Write `--raw`.                                     |
| `--sv`                      | Documented for older versions only. Leave it out.  |
| `::` multi-prompts, weights | Unsupported. Write one description.                |
| `--stop`, `--turbo`         | Unsupported.                                       |
| `--thinking`                | Refused by the provider. It is Midjourney V9 only. |
| `--tile x`, `--tile y`      | Documented for V9 only. Write `--tile`.            |

## Not for this server

- `--repeat`, `--fast`, `--relax`, `--stealth` and `--public` belong to the Midjourney account, and `--draft` and the video flags (`--video`, `--motion`, `--loop`, `--end`, `--bs`) to other surfaces. Leave them out.
- A parameter the provider refuses fails the task with its reason. Fix the prompt from that message and report it to the user.

## Sources

- <https://docs.midjourney.com/hc/en-us/articles/32199405667853-Version>
- <https://docs.midjourney.com/hc/en-us/articles/32859204029709-Parameter-List>
- <https://docs.midjourney.com/hc/en-us/articles/32040250122381-Inspiration-Images>
- <https://docs.midjourney.com/hc/en-us/articles/32433330574221-Personalization>
- <https://docs.midjourney.com/hc/en-us/articles/35577175650957-Resolution>
