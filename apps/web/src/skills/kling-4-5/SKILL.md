---
name: kling-4-5
description: How to prompt Kling 4.5 Preview video, from a cheap draft to its final, with multi-shot scenes, dialogue, frames, and several reference images stitched into one first frame. Use before running Kling 4.5 Preview or Kling 4.5 Preview Final.
---

# Kling 4.5 Preview prompt guide

Checked 2026-12-25 against Kling's 4.5 Preview page and API docs, its official 4.5 skills (prompt, multi-image reference, intro trim), Tu-zi's 4.5 guide and this server's adapter. Generates 4 to 45 s clips with stereo dialogue, music and effects from text, a first frame, a first and last frame, or several references on one reference sheet.

## Draft first, then finish

- `resolution: "480p"` is a **draft**, at about a quarter of the 1080p price. Watch it with sound and check motion, cuts and dialogue.
- To finish a draft you like, run `kling-4.5-preview:final` with the draft's Obsura output URL as its only reference, role `continue`. It renders that same clip at 1080p. It takes no prompt, params or frames.
- Finish a draft within 14 days; Kling refuses it later. A draft and its final are billed separately, each per second.
- To change the content, run a new draft. A final only raises the resolution. Pick `resolution: "1080p"` directly only when a draft is not worth the wait.

## Controls vs prompt

- Put `aspectRatio`, `resolution` and `duration` in `params`. They win over anything the prompt says.
- With a first frame, the video takes the frame's aspect ratio and `aspectRatio` is ignored. Crop or pad the image to the ratio you want.
- Audio is always on. Kling may add subtitles and music by default, so write `no subtitles` / `无字幕` or `no background music` / `无背景音乐` when you don't want them.
- Frames are JPEG or PNG, at least 300 px a side, 2:5 to 5:2. `reference` images are not accepted here: put several on one reference sheet. Describe voices in words.

## Writing the prompt

Start with one sentence for subject, scene, action and mood. Then add only the camera, timing, sound and constraints that matter. Longer is not better.

- **Describe what is visible.** Replace abstract words with light, material, composition and action.

| Instead of          | Write                                                                 |
| :------------------ | :-------------------------------------------------------------------- |
| premium look        | side backlight traces the edges, blurred background, fine matte grain |
| vintage             | yellowed walls, worn furniture corners, warm incandescent bulb        |
| don't show the face | seen from the side, on the phone                                      |

- **Cause and effect.** Give the starting state, the steps in between and the result. Kling follows the physical order you describe.
- **Performance.** Show emotion through observable action: gaze, pauses, posture, and when each one changes.
- **Camera.** Name the framing and the move (push in, pull back, pan, track, orbit), and tie each change to a moment in the action.
- **Exclusions.** Prefer saying what you want. Keep the negative list short and on topic.

## Multi-shot scenes

Write shots in order with time ranges that add up to `duration`, and say where to cut. For each one give picture, action, mood and camera, and how it connects to the next. Keep clothing, positions, eyelines and light consistent across cuts. Time ranges alone don't make a cut: write `cut to`, or `one continuous shot` when you want none.

```text
Overall: <scene and texture>, <visual style>, <camera character>.
0-Xs: <picture, action, mood>
X-Ys: <how the camera moves, added detail>
Y-end: <closing picture>
Sound: <who says what>; <ambience>; <music>; <effects>
```

## Dialogue and sound

- Keep speaker, delivery and line together: who speaks, language or accent, pace, tone, then the line in quotes, written in the language it is spoken in.
- With several speakers, give each a distinct voice and say that the others stay silent. Leave about half a second between lines, and allow 2.5 to 3.5 English words or 4 to 5 Chinese characters per second.
- Describe ambience, effects and music separately, and say which one leads.
- For on-screen text give the exact words, position, how long it stays and whether it follows the dialogue.

## Frames

- **First frame:** write what happens next, not what the image already shows.
- **First and last frame:** write the path between them: subject movement, camera movement and any cuts. A last frame needs a first frame.

## Reference sheet

To keep characters, outfits, props or a place from several images, stitch them into one sheet and pass it as the only `first-frame`. Kling reads the panels as references, cuts to the film, and you trim off any sheet frames left at the start.

### 1. Stitch the sheet with code

Use ffmpeg, ImageMagick or Pillow, which only scale and place the originals; an image model would redraw them.

- Make the canvas the video's aspect ratio, for example 1920x1080 for 16:9.
- Scale each image to fit its panel without stretching. Give the main character the largest panel, and keep every panel's short side at 256 px or more.
- Add no labels, numbers, borders or watermarks, and crop out bystanders and text. They can turn up in the film.

Two 16:9 images stacked on the left, one image filling the right half:

```bash
ffmpeg -i 1.png -i 2.png -i 3.png -filter_complex "\
[0:v]scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:-1:-1,setsar=1[a];\
[1:v]scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:-1:-1,setsar=1[b];\
[2:v]scale=960:1080:force_original_aspect_ratio=decrease,pad=960:1080:-1:-1,setsar=1[c];\
[a][b][c]xstack=inputs=3:layout=0_0|0_h0|w0_0" -frames:v 1 sheet.png
```

Look at the sheet, then put it at a public URL: `run` takes no local files and Obsura has no upload. If you have nowhere to host it, ask the user for a place.

### 2. Write the prompt

Open with the paragraph below, then map every panel by its position on the finished sheet, never as "image 1" or a file name. Then write the shots as usual, timed from the cut.

```text
REFERENCE SHEET. The first frame is not part of the film: it is a reference sheet. The sheet is silent and is not shown: the film begins on the very next frame with a hard cut to shot 1, full frame, and never shows the sheet or its panels again. The panels are design reference only. All timings count from the cut.
Panel map: the top-left panel shows <the cat's face, outfit and backpack>, the bottom-left panel <the robot>, the right panel <the campsite and its light>.
Shot 1 (0-3s): <picture, action, camera, sound>
```

If a face drifts, give its panel more area or add a close-up of it, and name its key features in the prompt.

### 3. Trim the opening

The number of sheet frames differs in every video, so count them each time. Finish the draft first: pass its untrimmed Obsura URL to `kling-4.5-preview:final`, then count again on the final and trim that.

```bash
ffmpeg -i raw.mp4 -vf showinfo -frames:v 12 -fps_mode passthrough frame_%02d.png
```

Look at the frames in order, and extract more if the film hasn't started. `X` is the number of frames before the first full-screen one with no trace of the sheet, blended frames included. If `X` is 0, deliver the video as it is. Otherwise cut `X` frames of picture and `X / fps` seconds of sound. For `X` = 7 at 24 fps:

```bash
ffmpeg -i raw.mp4 -vf "trim=start_frame=7,setpts=PTS-STARTPTS" -af "atrim=start=0.291667,asetpts=PTS-STARTPTS" -c:v libx264 -crf 18 -c:a aac trimmed.mp4
```

Re-encode as above: with `-c copy` some players still show the sheet. Extract the first frames of `trimmed.mp4` with `-ignore_editlist 1` before `-i`; it is done when the first one is the film. Keep the original, and tell the user how many frames you cut.

## Example

```text
A rainy evening at a small train station, realistic film look, soft cool light, steady camera. No subtitles, no background music.
0-4s: Wide shot. An elderly man in a grey coat waits on a bench, a paper bag on his knees. A train pulls in and its light sweeps across the wet platform.
4-8s: Cut to a medium shot on the opening door. A girl of about ten in a yellow raincoat steps down, looks left, then right, and stops when she sees him.
8-12s: Cut to a close-up of the man. He stands, breathes out, and says in English, slowly and warmly: "You got taller." The camera pushes in slightly.
Sound: rain on the metal roof, the door chime, train brakes fading. His voice stays clear above the rain.
```

## Sources

- <https://kling.ai/feature/kling-4-5-preview>
- <https://klingai.com/document-api/api/video/4-5-preview/text-to-video>
- <https://klingai.com/document-api/api/video/4-5-preview/image-to-video>
- <https://klingai.com/document-api/api/video/4-5-preview/draft-to-video>
- <https://klingai.com/document-api/api/get-started/kling-skills>
- <https://api.tu-zi.com/docs/api/video-kling-4-5>
