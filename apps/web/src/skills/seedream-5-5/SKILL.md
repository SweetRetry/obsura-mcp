---
name: seedream-5-5
description: How to prompt Seedream 5.5 images, with transparent PNG, multi-reference edits and layer decomposition. Use before running Seedream 5.5 or Seedream 5.5 Layers.
---

# Seedream 5.5 prompt guide

Checked 2026-12-03 against the Volcengine Ark docs and this server's catalog. Covers `Seedream 5.5` and `Seedream 5.5 Layers`.

## Transparent PNG assets (`transparent: true`)

- Turning on `transparent: true` requests native RGBA PNG output, but the model can still draw a floor, pedestal, shadow or frame unless you exclude them in `prompt`.
- Describe the subject as an **isolated asset** with a **fully transparent background** and explicitly forbid ground, scenery, frames, drop shadows and extra objects.

```text
One 3D plush blue whale mascot wearing a tiny yellow raincoat, stitched smile, soft studio lighting. Isolated sticker asset on a fully transparent background, no floor, no shadow, no scenery, no frame, no text.
```

## Layer decomposition (`Seedream 5.5 Layers`)

- Pass **1 image reference** (`role: "reference"`). Leave `prompt` empty; this mode does not need one.
- **Billing**: every returned layer is billed as one output image (`0.13 CNY` at `1K`/`1.5K`, `0.23 CNY` at `2K`, plus `0.05 CNY` for the input image). The default `layers` cap is `30`, which quotes for 30 outputs; lower `layers` to a tight upper bound when decomposing simple graphics.
- Outputs return the base image plus each decomposed PNG layer with its `z` order and pixel `box`. Enable `textRecognition: true` when you also want recognized `text` on text layers.

## Multi-reference, editing and text

- **Multi-reference (up to 10 images)**: assign one clear role per reference image by order (`Image 1` / `图1`, `Image 2` / `图2`) such as subject identity, outfit or setting, and state one shared lighting direction and perspective. Each reference image adds `0.05 CNY`.
- **Iterative editing**: state the exact change and explicitly lock everything else (`Change the chair frame to brick red; keep the floor, table, wall and lighting unchanged`).
- **On-image text**: wrap every literal string in double quotes and name its placement (such as `"KIM COFFEE"` centered at top).

## Sources

- <https://console.volcengine.com/ark>
