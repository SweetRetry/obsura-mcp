---
name: suno
description: How to prompt Suno v6 instrumentals and songs with lyrics. Use before running Suno v6.
---

# Suno v6 prompt guide

Checked 2026-12-03 against Suno prompt docs and this server's Tu-zi adapter. One run returns two MP3 tracks (two variations of the same prompt).

## How this server calls it

- This model has no controls and takes no `references`. Everything goes in `prompt`, and `params` must stay empty.
- This server sends only `{ prompt, mv: "chirp-hawk" }` to Tu-zi. Separate Suno fields (`tags`, `title`, `make_instrumental`, `exclude`) are not exposed here, so put style, mood, tempo, vocal or instrumental direction, and any lyrics inside `prompt`.
- Keep `runs` at 1 unless the user wants more than two variations.

## Instrumental tracks

- Start `prompt` with `[Instrumental]` or `Instrumental only, no vocals.`, then state genre, 2 to 3 core instruments, mood, tempo (for example `118 BPM`), and pacing.
- To shape how an instrumental builds and resolves, add bracketed section tags on their own lines (`[Intro]`, `[Build-up]`, `[Drop]`, `[Guitar Solo]`, `[Outro]`, `[End]`).

```text
[Instrumental] Gentle ambient piano lullaby. Soft felt piano, warm sustained strings pad, faint music-box twinkles. Slow tempo around 66 BPM, major key, calm and tender. No vocals, no drums.
```

## Songs with lyrics

- Put concise style cues at the top (genre, instruments, vocal profile, mood, BPM) rather than prose sentences.
- Place lyrics under bracketed section headers so Suno treats the labels as direction instead of singing them.
- Keep bracket tags in English even when the lyrics are in another language, and avoid piling more than a few tags onto one section.

| Syntax  | Role                                    | Examples                                                                                                                      |
| :------ | :-------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------- |
| `[...]` | Structure and arrangement cues (unsung) | `[Intro]`, `[Verse 1]`, `[Pre-Chorus]`, `[Chorus]`, `[Bridge]`, `[Instrumental Break]`, `[Outro]`, `[End]`, `[Female Vocals]` |
| `(...)` | Backing vocals, echoes, ad-libs (sung)  | `(ooh-ooh)`, `(whispered)`, `(running out of time)`                                                                           |
| `{...}` | Non-musical sound effects               | `{vinyl crackle}`, `{crowd cheering}`                                                                                         |

```text
Alternative synth-pop, driving electronic drums, pulsating synth bass, emotional female vocals, 118 BPM

[Intro]
{soft synth pulse}

[Verse 1]
Midnight windows, shadows on the floor
(Let it go, let it go)

[Chorus]
WE ARE RUNNING OUT OF TIME!
(Running out of time)

[Outro]
[Fade Out]
[End]
```

## Sources

- <https://help.suno.com>
