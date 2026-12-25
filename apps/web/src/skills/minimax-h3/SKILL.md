---
name: minimax-h3
description: How to prompt MiniMax-H3 video, with its modes, references and camera commands. Use before running MiniMax-H3.
---

# MiniMax-H3 prompt guide

Checked 2026-12-03 against the MiniMax platform docs and this server's adapter. Generates 4 to 15 s video clips at `768p` or `2K` with native stereo audio.

## Modes and references

- Pass **either** keyframe anchors (`first-frame`, optionally with `last-frame`) **or** multimodal `reference` inputs (images, videos, audio), never both in the same task. This server rejects mixed calls.
- For **first-and-last-frame** tasks, focus `prompt` on the transition and motion between the two frames instead of re-describing static details.
- For **reference-to-video** tasks (up to 9 images, 3 videos and 3 audio clips), bind every asset explicitly in `prompt` by its 1-based order per media type (`@Image1`, `@Video1`, `@Audio1`), stating what it controls (face/wardrobe, setting, motion path, or voice) and what must stay consistent.

## Camera commands

MiniMax-H3 accepts bracketed camera commands inside `prompt`. Place a command right after the subject or action beat it applies to.

| Motion         | Bracket syntax                                |
| :------------- | :-------------------------------------------- |
| Truck          | `[Truck left]`, `[Truck right]`               |
| Pan            | `[Pan left]`, `[Pan right]`                   |
| Push / Pull    | `[Push in]`, `[Pull out]`                     |
| Pedestal       | `[Pedestal up]`, `[Pedestal down]`            |
| Tilt           | `[Tilt up]`, `[Tilt down]`                    |
| Zoom           | `[Zoom in]`, `[Zoom out]`                     |
| Dynamic / Hold | `[Shake]`, `[Tracking shot]`, `[Static shot]` |

- Stick to **one primary camera direction per shot** so the subject does not drift within 4 to 15 s.
- Up to 3 compatible commands can be combined inside one bracket (`[Pan left, Pedestal up]`), or chained sequentially across beats (`[Push in], then ... [Pull out]`).
- Modulate speed (`at slow speed`, `at a brisk pace`) or amplitude (`with small amplitude`, `with large amplitude`) in plain text right beside the camera move.

## Writing the prompt

- Follow this order: asset roles, subject and action, environment and lighting, camera command, audio and style.
- State what should happen; avoid negative-prompt phrasing.
- Put `aspectRatio`, `resolution` and `duration` in `params`, not in `prompt`.

```text
@Image1 defines the barista's face and apron. Close-up of the barista pouring steamed milk into a ceramic cup to form a white tulip. Warm morning cafe lighting with soft sunbeams. [Push in] at slow speed. Gentle hiss of a steam wand and soft cafe chatter.
```

## Sources

- <https://platform.minimax.io/docs>
