---
name: vfx-reference
description: Makes a VFX reference, one image of a stylized effect alone on black, for a video model to copy the effect's shape, colors and rendering from. Use before making a video with a slash, blast, beam, aura or other showpiece effect (特效参考图, 技能特效, 大招), or when an effect made from text alone looks generic.
---

# VFX reference guide

A VFX reference is a still of one effect at its peak, with nothing else in the picture. The image fixes the design: silhouette, colors, edges, rendering. The video prompt then only has to say how it moves. Make it with Midjourney V9 and load the `midjourney-9` skill for the syntax.

Tested 2026-12-26 on Midjourney V9 and HappyWan.

## Design the effect

Treat it as a key visual, not a stock element. "A fireball explosion, isolated, centered, wide margins, photorealistic" returns exactly that: a clean, forgettable asset.

- **One move**: name an action with a start, a direction and an end, such as a slash that sweeps from the upper left and lands at the lower right. Abstract energy ("a spiral burst around a star-shaped core") came back as galaxies.
- **One silhouette**: a single huge shape that reads at thumbnail size, thick at one end and needle-thin at the other, coming at the viewer in extreme foreshortening.
- **Few, large secondary pieces**: give a count and a size, "a dozen large angular shards". Sparks and particles without a count fill the frame with dots and bury the shape.
- **Three tones and one accent**: assign each color to a place, from the hottest edge outward, "white inner edge, hot magenta body, deep indigo outer edge", then one contrasting accent for a small part such as the lightning.
- **Brightness from color**: "brightness shown only by flat color steps" keeps edges hard. Asking for glow, even only at the core, spreads haze everywhere.
- **One direction of flow**: every flame tongue and shard bends or flies along the move.
- **The look**: take it from the user and name what is visible, such as flat cel shading, ink outlines or painted strokes. "Stylized" alone says little. With no look given, use the cel-shaded anime look of the example.

## Write the prompt

Fill in the brackets, in this order.

```text
Pitch-black background, pure black filling every corner. Pure VFX, the effect itself is the only subject: [one colossal shape and its move, from where to where], [how it swells and tapers, foreshortening]. [Rendering and edge quality], [tone 1 and its place], [tone 2 and its place], [tone 3 and its place]. [Secondary shapes that follow the flow]. [Count and size of the shards], [accent color and the part that carries it]. Clean empty black everywhere else. Bold graphic silhouette, [outlines], brightness shown only by flat color steps. [Medium], vibrant saturated colors, maximum contrast. --no people, character, face, hands, weapon, ground, landscape, sky, space, galaxy, stars, dust, bokeh, lens flare, text, frame, paper --ar 16:9 --s 600
```

- **Black goes first.** Opening with it and closing on "Clean empty black everywhere else" gave corners within 1 of pure black (0 to 255) in 4 of 4 images. A burst prompt with the opening alone came back dark, but tinted into the corners. "Deep black negative space" in the middle of an ink-brush prompt gave three pale backgrounds and a red one: brush and ink words bring paper with them.
- **`--s 600`** is the tested value for this workflow. Leave out `--raw`.
- **`--ar`** matches the video.

The example below gave the reference used in the video test:

```text
Pitch-black background, pure black filling every corner. Pure VFX, the effect itself is the only subject: one colossal crescent slash of energy sweeping from the upper left and crashing toward the viewer at the lower right, its near end swelling huge in extreme foreshortening, its far end tapering to a needle point. Three flat cel-shaded tone steps with razor-sharp edges, white inner edge, hot magenta body, deep indigo outer edge. Thick flame-shaped tongues tear off the back of the arc, all bending the same way along the swing. A dozen large angular shards fly off the tip, two thick zigzag bolts in acid yellow wrap around the arc. Clean empty black everywhere else. Bold graphic silhouette, thin dark ink outlines, brightness shown only by flat color steps. 2D hand-drawn sakuga effects animation frame, vibrant saturated colors, maximum contrast. --no people, character, face, hands, weapon, ground, landscape, sky, space, galaxy, stars, dust, bokeh, lens flare, text, frame, paper --ar 16:9 --s 600
```

## Pick one image

Look at all four and choose one. It passes when:

- The effect is alone: no hand, figure, weapon or scenery. `--no` only weakens a word, and one of four images still had a hand in it.
- The background is black up to every edge.
- The silhouette reads at a glance, and the move has a clear direction.
- It reads as a move, not as a galaxy, a spearhead or another object.
- The three tones are separate shapes with hard edges, not a blur of glow.

When none passes, change the line behind the fault and run again. For a second effect, make a second image.

## Use it in a video

Load the video model's skill, then pass the image by what the model accepts:

| Model takes                                 | Pass the image as                                               |
| :------------------------------------------ | :-------------------------------------------------------------- |
| `reference` images (HappyWan, Seedance 2.5) | A `reference`                                                   |
| Frames only (Kling 4.5 Preview)             | A panel of a reference sheet, as the `kling-4-5` skill explains |

As a plain `first-frame` it opens the clip on the finished effect over black, so do that only for a clip of the effect alone.

- **Say what it controls and what to ignore**: `斩击特效的造型、配色、描线和色块质感参考 @图1，不参考原图的黑色背景。`
- **Repeat the design in words** at the moment the effect appears, in the same colors and parts as the image prompt.
- **Time three phases**, because the image shows only the peak: a still build-up, a sudden release that grows from a thin point to full size, then a break-up where the shapes tear apart, darken and vanish.
- **Match the rendering**: give the whole clip the same medium as the reference.
- **Compose for it**: the clip tends to keep the arc and angle of the image, so place the character and camera where that shape fits.

In the HappyWan test the slash kept the arc, three tones, outlines and lightning of the image, while the swordsman and the plaza came from the text and the black stayed out.

## Sources

- <https://docs.midjourney.com/hc/en-us/articles/32173351982093-No>
- <https://web.archive.org/web/20181216134143/https://nexus.leagueoflegends.com/wp-content/uploads/2017/10/VFX_Styleguide_final_public_hidpjqwx7lqyx0pjj3ss.pdf>
