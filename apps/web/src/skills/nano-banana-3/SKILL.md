---
name: nano-banana-3
description: How to prompt Nano Banana 3 images, covering text, references, masks, cutouts, transparent PNG, layers, SVG and upscaling. Use before running any Nano Banana 3 entry.
---

# Nano Banana 3 prompt guide

Checked 2026-12-10 against the Gemini API image generation docs and live calls through Google AI Studio. Covers `Nano Banana 3`, `Nano Banana 3 Transparent`, `Nano Banana 3 Layers`, `Nano Banana 3 SVG` and `Nano Banana 3 Upscale`.

## Pick the entry

| Goal                                                               | Entry                       |
| :----------------------------------------------------------------- | :-------------------------- |
| Text to image, edits, multi-reference, mask edits, video to image  | `Nano Banana 3`             |
| RGBA PNG: stickers, icons, product cutouts, object segmentation    | `Nano Banana 3 Transparent` |
| Split one image into separate full-canvas layers                   | `Nano Banana 3 Layers`      |
| Editable vector poster, logo or icon, or redraw an image as vector | `Nano Banana 3 SVG`         |
| Enlarge one image without changing its content                     | `Nano Banana 3 Upscale`     |

## Writing the prompt

- Describe a scene in full sentences, not a keyword list: subject, action, setting, lighting, camera or lens, mood and style.
- Be specific about materials and details ("brushed brass with green patina", not "old metal").
- State the purpose when it matters ("a YouTube thumbnail", "an app store icon", "a product shot for a white-background catalog").
- Ask for a positive picture of what you want. "An empty street" works better than "no cars".
- Photorealism: name the shot type, lens and light ("85mm portrait, soft window light from the left, shallow depth of field").
- Illustration and stickers: name the style, line weight and palette, and the background ("bold outlines, cel shading, white background").

## Text in images

- Put every exact string in quotes and say where it goes and how it looks: `the title "PARIS JAZZ 2026" in a condensed sans serif across the top`.
- Keep strings short. Long paragraphs come out garbled; spell out a headline, a subtitle and a few labels at most.
- For an infographic or menu, write the text content first in the prompt, then describe the layout.

## Controls

- `aspectRatio`: 10 standard ratios plus banners `4:1`, `1:4`, `8:1`, `1:8`. `adaptive` (the default) lets the model choose, and keeps the reference's frame when editing.
- `resolution`: `1K` (about 1 MP), `2K` (about 4 MP), `4K` (about 16 MP), `8K` (about 67 MP). Layers and SVG stop at `4K`. Billed per image by tier: $0.0336, $0.0504, $0.113, $0.3402. `8K` with `quality: "high"` can take several minutes.
- `quality`: how long the model thinks before drawing. `low` is fastest and suits simple scenes; `medium` is the default; `high` helps dense layouts, many objects, precise text, segmentation and layer splits, and can take minutes at 4K.
- `webSearch`: `true` grounds the picture in live Google Search results: weather, scores, prices, recent events, a real product's current design. It never uses real photos of people from the web. Leave it off for invented scenes.

## References

- Up to 14 references per task. Refer to each by what it shows or by order ("the woman in image 1", "the jacket in image 2") and give each one job: identity, outfit, product, setting or style.
- The model keeps up to 4 characters and 10 objects consistent across one image. Beyond that, fidelity drops.
- To edit, pass the photo and say exactly what changes and what stays: `Replace the mug with a matte terracotta one. Keep the hand, lighting, framing and background unchanged.`
- An RGBA PNG reference keeps its transparency through material, color and style edits in the Transparent mode.

## Video to image

- Pass an mp4 as a `reference` on `Nano Banana 3`. The model reads the frames and uses them as context, not as pixels to copy.
- Good asks: a thumbnail that summarizes the video, a cinematic poster, a storyboard frame of one moment, an infographic of the steps shown, fan art of a scene.
- Name the moment you mean ("the jump near the end") and what the image is for. Add text as in any prompt.

## Mask edit

- Pass the photo as `reference` and a mask as `mask`. Only the white area changes; black pixels stay as they are.
- The mask must be a binary PNG with exactly the photo's pixel width and height. A JPEG mask or a size mismatch is refused.
- Describe only what goes inside the masked area and match it to the scene's light: `Inside the mask, a golden knight helmet with a red plume, lit by the same warm light.`

## Prompt-driven vision tasks

These are ordinary `Nano Banana 3` or `Nano Banana 3 Transparent` calls with one image reference and a precise prompt. Use `quality: "high"`.

- **Single cutout** (Transparent): `Segment and extract only the red espresso machine onto a transparent background. Keep it at its original canvas position, scale, lighting and edge detail. Remove everything else, including shadows on the counter.` For a standalone catalog asset, end with `Center the isolated object on the canvas with even transparent margins` instead.
- **Several cutouts** (Transparent): name each object and ask for one image per object. The model does not always return the exact count asked for.
- **Cutout from a marked photo** (Transparent): draw a circle or arrow on the photo and ask to extract "the object marked in red".
- **Metric depth**: `Produce a metric depth map using a continuous rainbow gradient: black at 0 m, red at 0.8 m, yellow at 1.8 m, green at 3.2 m, cyan at 5.3 m, blue at 8.7 m, magenta at 16.5 m, white at infinity. No original colors, textures or shadows.` Say whether glass is see-through or a surface.
- **Surface normals**: ask for a camera-space normal map with the RGB convention you need (for example X to red, Y to green, Z to blue).
- **Instance masks**: ask for each instance of a class (every person, every car) painted in one distinct flat color on black.

## Transparent mode

- Returns RGBA PNG. Describe an isolated asset and say what must not appear: `A brass steampunk compass game icon with crisp silhouette edges, no outline, no outer glow, no drop shadow.`
- Without that, the model may still draw a floor, pedestal or soft shadow.
- Hair, fur, foliage and glass keep their fine edges; ask for them explicitly when they matter.
- Any tier up to `8K` works; transparent PNGs are larger than JPEGs, so prefer the smallest tier the use needs.

## Layers mode

- Pass 1 image reference. `layers` is 3 to 6, and `resolution` sets each layer's tier. The first layer is the fully inpainted background; every other layer is one element on transparency, registered to the full canvas so the layers stack back into the original.
- `prompt` is optional. Use it to say which element goes on which layer: `Layer 2: the ceramic mug with its contact shadow. Layer 3: the eucalyptus sprig.`
- Each returned layer is billed as one image at the chosen tier. Use `quality: "high"` for 5 or 6 layers or crowded scenes.

## SVG mode

- Returns two outputs: a self-contained layered SVG with editable `<text>` and `<g>` groups, then a flattened PNG preview.
- Works best for flat posters, logos, icons, badges and typography. Photorealistic scenes come out as embedded rasters, not vectors.
- Name every string that must stay editable text. The SVG may load Google Fonts by URL; without network access a viewer falls back to a system font, so check the PNG preview for the intended look.
- With 1 image reference, the model redraws that image as a layered vector illustration.
- Billed per call at about `$0.12` (1K), `$0.14` (2K) or `$0.21` (4K), since the SVG markup is billed as text tokens.

## Upscale mode

- Pass exactly 1 image and no prompt. The framing and aspect ratio stay the same.
- `2K` and `4K` enlarge small images up to 4x: a 512 px square becomes 2048 px at `4K`, and is billed at the tier actually delivered.
- `8K` needs a 2K-tier source (a long side of at least 4096 px, or about 4 MP). A smaller source is refused; upscale it to `2K` or `4K` first.
- For the sharpest result, generate at `2K` and upscale to `4K`, rather than upscaling a 1K image.

## Limits

- Best languages for prompts and in-image text: English, Chinese (zh-CN), Japanese, Korean, Spanish, French, German, Portuguese, Hindi, Arabic and a few more.
- The model does not always return the number of images a prompt asks for.
- Every image carries an invisible SynthID watermark.
- Safety filters can block a prompt; the task then fails with the block reason.
