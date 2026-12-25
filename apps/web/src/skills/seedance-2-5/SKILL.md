---
name: seedance-2-5
description: How to prompt Seedance 2.5 video, reference its assets and edit clips. Use before running Seedance 2.5 or 2.5 Flash, or their Edit entries.
---

# Seedance 2.5 prompt guide

Checked 2026-12-03 against the Volcengine Ark docs and this server's catalog. Covers `Seedance 2.5`, `Seedance 2.5 Edit`, `Seedance 2.5 Flash` and `Seedance 2.5 Flash Edit`.

## Picking the right entry

- **Base vs Edit**: Base entries (`Seedance 2.5`, `Seedance 2.5 Flash`) do not accept `video-edit`. Pick **Seedance 2.5 Edit** or **Seedance 2.5 Flash Edit** for video editing: they send `omni_reference_task_type: "edit"`, lock `ratio` to `adaptive`, and match the source video's length (`duration: -1`).
- **Drafting cost**: Prototype motion and timing on `Seedance 2.5 Flash` (`480p`/`720p`, up to 20 references) before rendering final clips on `Seedance 2.5` (up to `4K` and 50 references). Runs with a reference video use the video-in token rate, cannot be quoted upfront, and are billed from the tokens Ark reports.

## Controls vs prompt

- Put aspect ratio, resolution, duration (4 to 30 s), audio generation, watermark and `lastFrame` in `params`, never in `prompt`. Writing `"10 seconds"` or `"4K"` inside `prompt` can appear as on-screen text or distort the scene.
- Keep `aspectRatio` at `adaptive` when using a first frame or extending a video so the output follows the input's shape.
- Set `lastFrame: true` when chaining consecutive clips: the run returns the final frame image as a second output ready to pass as the next task's `first-frame`.

## Referencing assets

Name each `reference` asset in `prompt` by its 1-based order within its media kind: `@Image1` / `@图片1`, `@Video1` / `@视频1`, `@Audio1` / `@音频1`. Assign one clear job per asset (identity, wardrobe, environment, camera motion, or voice/BGM) and state what to ignore when borrowing motion or audio from a clip.

| Entry                               | Max references | Breakdown                                  |
| :---------------------------------- | :------------- | :----------------------------------------- |
| Seedance 2.5 / 2.5 Edit             | 50             | Up to 30 images, 10 videos, 10 audio clips |
| Seedance 2.5 Flash / 2.5 Flash Edit | 20             | Mixed images, videos and audio clips       |

- **Editing (`:edit` entries)**: Name the source video (`@Video1` / `@视频1`) with an explicit edit verb (`add`, `remove`, `replace`, `change` / `添加`、`移除`、`替换`、`修改`). Do not call it a "reference video", or the model may treat the job as a fresh generation. Source video must be 4 to 30 s.
- **Extending**: State `extend` or `continue` (`延长` / `续写`) explicitly from `@Video1` / `@视频1` on the base entry with `aspectRatio: "adaptive"`.

## Writing the script

- Write like a director's brief in chronological order: asset roles, subject and observable verb-driven actions, environment and lighting, visual style, camera move, and sound.
- Use **second-level timestamps** (`0-5s:`, `5-15s:`) to pace multi-beat or multi-shot clips up to 30 s.
- Stick to one shot scale and one camera move per shot (such as slow dolly-in, low-angle tracking, or static wide shot). Conflicting camera instructions cause drift.
- For on-screen titles, subtitles or speech bubbles, state the exact text, timing, placement and style directly in the prompt.
- With `audio: true`, put spoken lines inside `{}` or `""` with speaker, language and tone, and describe ambient SFX or music directly.

```text
0-5s: @Image1 stands beside the rain-streaked cafe window, sets down a ceramic cup, and looks toward the street. Medium close-up, slow dolly-in, warm tungsten interior against cool blue twilight. Soft rain on glass and quiet espresso steam.
5-10s: She turns to the camera and says (English, calm and warm): {We made it.} Camera holds steady as street lights blur in the background.
```

## Sources

- <https://console.volcengine.com/ark>
