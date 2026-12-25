---
name: seedance-2-0
description: How to prompt Seedance 2.0 video and reference its assets. Use before running Seedance 2.0, 2.0 Fast or 2.0 Mini.
---

# Seedance 2.0 prompt guide

Checked 2026-12-03 against the Volcengine Ark docs and this server's catalog. Covers `Seedance 2.0`, `Seedance 2.0 Fast` and `Seedance 2.0 Mini`.

## Scope and entry differences

- **Length and resolution**: All 2.0 entries generate 4 to 15 s clips (for clips up to 30 s or second-level timeline control, use the Seedance 2.5 family). `Seedance 2.0` supports up to `4K`; `Seedance 2.0 Fast` and `Seedance 2.0 Mini` run at `480p` or `720p` at lower token rates.
- **Video editing**: Unlike 2.5, the 2.0 family has no separate Edit entry. Pass the source clip as a `reference` video directly to the base entry and state the edit action clearly in `prompt`.
- **Cost**: Runs with a reference video use the video-in token rate, cannot be quoted upfront, and are billed from the tokens Ark reports.

## Controls vs prompt

- Put aspect ratio, resolution, duration (4 to 15 s), audio generation, watermark and `lastFrame` in `params`, never in `prompt`. Writing `"10 seconds"` or `"4K"` inside `prompt` can appear as on-screen text or distort the scene.
- Keep `aspectRatio` at `adaptive` when passing a first frame, editing a video or extending a video so the output follows the input's shape.
- Set `lastFrame: true` when chaining consecutive clips: the run returns the final frame image as a second output ready to pass as the next task's `first-frame`.

## Referencing assets

All Seedance 2.0 entries accept at most **15 references** in total: up to **9 images**, **3 videos** and **3 audio clips**.

- Name each `reference` asset in `prompt` by its 1-based order within its media kind: `@Image1` / `@图片1`, `@Video1` / `@视频1`, `@Audio1` / `@音频1`.
- Give each asset one clear role (character identity, setting, camera motion, or voice/BGM) and keep the same tag throughout the prompt to avoid subject drift or duplicates.
- When using an audio reference for voice timbre or BGM only, say so explicitly so the model does not repeat the original speech.
- For **editing**, use an explicit verb (`add`, `remove`, `replace`, `change` / `添加`、`移除`、`替换`、`修改`) on `@Video1` / `@视频1`. For **extending**, state `extend` or `continue` (`延长` / `续写`).

## Writing the script

- Write in chronological order with observable verbs: asset roles, subject and action, scene and lighting, camera work, and sound.
- For multi-shot clips, sequence shots explicitly (`Shot 1:`, `Shot 2:` / `镜头1`、`镜头2`) rather than relying on fine second-level timestamps, which are less responsive on 2.0 than on 2.5.
- Stick to one shot scale and one camera move per shot (such as slow push-in, lateral truck, or static wide shot). Describe the camera's start position, direction and end state.
- With `audio: true`, put spoken lines inside `{}` or `""` with speaker and tone, and describe ambient sound effects or music directly.

```text
Shot 1: @Image1 walks through the narrow alley from @Image2 at dusk, pausing under a warm streetlamp to open a paper umbrella. Medium shot, slow push-in, damp cobblestones reflecting amber light. Light rain and distant footsteps.
Shot 2: Close-up as she looks up and says (English, soft and steady): {Let's go.} Static camera.
```

## Sources

- <https://console.volcengine.com/ark>
