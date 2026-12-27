---
name: character-sheet
description: Makes a character sheet, one wide image with a large main view plus front, side and back full-body views of the same person. Use for a reusable character asset, a turnaround or three-view sheet (人物设定图, 三视图), or a reference that keeps a character consistent, on any image model.
---

# Character sheet guide

For a reusable character asset: one wide image that holds a large main view and three full-body views (front, side, back) of the same person. It works on any image model and in any style. Where the model's own skill differs on syntax or params, follow the model's skill.

This skill fixes the layout and keeps the four views consistent. The look comes from the user: medium, rendering, palette and mood. The background is empty and the light is neutral and flat unless the user asks otherwise, because a sheet is a reference and later images copy whatever scenery, light or color cast it has.

## Before writing the prompt

- **Style**: put the look the user asked for in the style line, and make it as specific as they were or as their references show. Add no look they didn't ask for, such as photorealism, a studio-photo finish or a restrained palette. For a mixed look, say what each part governs: in "hyper-realistic 3D anime CG", anime shapes the face and proportions, and realism the materials.
- **Style in the design**: carry the look into the character line too, through face shape, eyes, hair, silhouette, materials and colors. A strong style line over a plain design still gives a plain sheet.
- **Style params**: leave them at the model's defaults. Change one only when the look calls for it or a result shows the need, never to hold the layout.
- **Effects**: keep energy, sparks and action out of the sheet, or every later image copies them. Glowing parts of the outfit or weapon are design and stay. When the user wants strong VFX, offer a separate key visual with the same character line, or a VFX reference from the `vfx-reference` skill when it is for a video.
- **Background and light**: write both lines out in the prompt, rendered in the user's style. Name a neutral color such as light grey; "sky blue" brings back a sky.
- **Style reference**: take the rendering, contrast and color logic from it, not its character, outfit, composition, scenery or light, unless the user asks for those. Its scenery tends to come through anyway, so exclude sky, clouds and landscape as well. Prefer a reference with a plain background: a battle scene passed as Midjourney's `--sref` turned the light grey background dark and added rim light in all four images.
- **Canvas**: `16:9`, at `2K` or above when the model offers it. The faces in the full-body views are small and break first at low resolution.
- **Fix the design in words**: face, age, build, hair, each garment with its cut, length, pattern and material, shoes, jewelry, weapon. The model invents whatever is left out, and differently in each view.
- **Describe the back**: back panels, closures, hair from behind, and where a crest or emblem sits. No other view shows it.
- **Give every one-sided item a side**: "sword on the character's left hip", not "sword at the hip". Have the side view show that side, or the item ends up hidden there and missing from the back.
- **Say how a weapon is carried**: "his right hand is closed around the shaft in all three full-body views". With only "visible in all three views", a spear often stands beside the figure as a loose prop.
- **Existing character**: pass the photo or earlier image as a `reference` and say what it fixes (face, outfit or both). Describe only what it doesn't show.

## Layout

| Area                     | View                                                | Must show                                                                                 |
| :----------------------- | :-------------------------------------------------- | :---------------------------------------------------------------------------------------- |
| Left, about 40%          | Main view, 3/4 angle, top of head to chest or waist | Whole face as the focal point, makeup, hair, headwear, collar, shoulders, jewelry, fabric |
| Right, about 60%, first  | Full body, front                                    | Whole outfit, arms clear of the clothes                                                   |
| Right, about 60%, second | Full body, side, close to 90 degrees                | True profile, not another 3/4 view                                                        |
| Right, about 60%, third  | Full body, back                                     | Back construction and any crest; the only view without a face                             |

The three full-body views share one scale, one head height and one foot baseline, and show everything from the top of the hair to the shoes.

## Template

Fill in the brackets and drop the lines that don't apply. Change the background and lighting line only when the user asked for something else.

```text
[Style: medium, rendering, palette, contrast, mood]. Character sheet of one single character on one wide canvas.

Character: [age, build, face, makeup, hairstyle, headwear]. Wearing [garments from inner to outer, with cut, length, pattern, material and color], [shoes], [jewelry and accessories], [weapon and which side it is on]. Back of the outfit: [back panels, closures, crest and its position].

Left 40% of the canvas: one large main view at a 3/4 angle, head turned slightly and naturally, framed from the top of the head to the [chest / waist]. The complete face is the focal point, with the hair, headwear, collar, shoulders and jewelry in view.

Right 60% of the canvas: three full-body views side by side, in this order: front, exact 90-degree profile of the character's [left / right] side, back. Same body proportions, same head height, same foot baseline. Relaxed standard standing pose, arms slightly away from the body so they don't cover the clothes. Hair, outfit, shoes and accessories are fully visible from head to toe. The back view shows the complete back construction of the same outfit. The [weapon or one-sided item] is [held in the closed right hand / worn on the left hip] in all three full-body views, always on the character's [left / right] side.

All four views are the same person: identical face, age, build, hairstyle, outfit and accessories. Cut, garment length, pattern, jewelry and weapon position match exactly in every view.

Empty, plain, uniform light grey background with no scenery, props or gradient. Neutral white, flat, even lighting with no rim light, no dramatic shadows and no color cast. All four views share the same style, background and lighting, and nothing covers the figures.

Exactly four figures: one main view and three full-body views. No 2x2 grid, no full-body main view, no frontal ID-photo pose, no second face close-up, no extra poses or detail panels, no text or labels.
```

On a model with an exclusion flag, such as Midjourney's `--no`, move the last line's exclusions there and keep "exactly four figures" in the text.

## Check the result

Download the image and look at it before delivering it:

- Four figures in the 40/60 layout, and the main view stops at the chest or waist.
- The heads and feet of the three full-body views line up, and nothing is cropped.
- The side view is a real profile: one eye, nose in outline.
- The back view is the same outfit from behind, not a redesign: same length, pattern, layers and hair.
- One-sided items are present in all three full-body views and stay on the character's own side, so they appear mirrored between front and back.
- The face matches between the main, front and side views.
- The style is the one the user asked for, and the same in all four views.
- The background is empty and the light is flat and neutral, unless the user asked otherwise: no sky, landscape or color cast, and no glow except on parts designed to glow.

If one view is wrong and the model has `image-edit`, pass the sheet back as a `reference`, name the one change and lock the rest: `Turn the third figure to an exact 90-degree side profile. Keep the other three figures, the outfit, scale, background and lighting unchanged.` If the layout is wrong, run the prompt again.
