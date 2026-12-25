---
name: kling-4-5
description: How to prompt Kling 4.5 Preview video, from a cheap draft to its final, with multi-shot scenes, dialogue and frames. Use before running Kling 4.5 Preview or Kling 4.5 Preview Final.
---

# Kling 4.5 Preview prompt guide

Checked 2026-12-22 against Kling's 4.5 Preview page and API docs, the writing chapter of Kling's 4.0 handbook (Kling has published no 4.5 prompt guide), Tu-zi's 4.5 guide and this server's adapter. Generates 4 to 45 s clips with stereo dialogue, music and effects from text, a first frame, or a first and last frame.

## Draft first, then finish

- `resolution: "480p"` is a **draft**, at about a quarter of the 1080p price. Watch it with sound and check motion, cuts and dialogue.
- To finish a draft you like, run `kling-4.5-preview:final` with the draft's Obsura output URL as its only reference, role `continue`. It renders that same clip at 1080p. It takes no prompt, params or frames.
- Finish a draft within 14 days; Kling refuses it later. A draft and its final are billed separately, each per second.
- To change the content, run a new draft. A final only raises the resolution. Pick `resolution: "1080p"` directly only when a draft is not worth the wait.

## Controls vs prompt

- Put `aspectRatio`, `resolution` and `duration` in `params`. They win over anything the prompt says.
- Audio is always on. Kling may add subtitles and music by default, so write `no subtitles` / `无字幕` or `no background music` / `无背景音乐` when you don't want them.
- Frames are JPEG or PNG, at least 300 px a side, 2:5 to 5:2. No other reference media: describe characters, voices and style in words.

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

Write shots in order with time ranges that add up to `duration`, and say where to cut. For each one give picture, action, mood and camera, and how it connects to the next. Keep clothing, positions, eyelines and light consistent across cuts.

```text
Overall: <scene and texture>, <visual style>, <camera character>.
0-Xs: <picture, action, mood>
X-Ys: <how the camera moves, added detail>
Y-end: <closing picture>
Sound: <who says what>; <ambience>; <music>; <effects>
```

## Dialogue and sound

- Keep speaker, delivery and line together: who speaks, language or accent, pace, tone, then the line in quotes, written in the language it is spoken in.
- With several speakers, give each a distinct voice and say that the others stay silent. Leave about half a second between lines.
- Describe ambience, effects and music separately, and say which one leads.
- For on-screen text give the exact words, position, how long it stays and whether it follows the dialogue.

## Frames

- **First frame:** write what happens next, not what the image already shows.
- **First and last frame:** write the path between them: subject movement, camera movement and any cuts. A last frame needs a first frame.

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
- <https://klingai.com/document-api/api/usage-guide/kling-4-0>
- <https://api.tu-zi.com/docs/api/video-kling-4-5>
