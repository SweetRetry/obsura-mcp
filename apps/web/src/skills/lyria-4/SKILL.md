---
name: lyria-4
description: How to prompt Lyria 4 music, with audio references and multi-turn edits. Use before running Lyria 4.
---

# Lyria 4 prompt guide

Checked 2026-12-16 against the Gemini API music generation docs and live calls through Google AI Studio. One run produces a 48 kHz stereo track (45 seconds to 5 minutes) plus a Markdown song plan and lyrics on the output's `text` field.

## Writing the prompt

- Combine six pieces in full sentences: genre or hybrid, mood, instrumentation, tempo and key (`120 BPM in D minor`), vocal style (or `purely instrumental`), and structure.
- Name eras, production textures and energy shifts ("early 1990s boom-bap", "warm analog tape saturation", "low-intensity verse building to a soaring chorus").
- State the target length in the prompt when it matters ("a 90-second track", "a 3-minute full song"). Range is 45 seconds to 5 minutes.
- Use `[mm:ss - mm:ss]` timestamps when you want arrangement events at specific moments.
- For vocals, put custom words after `Lyrics:` using section headers such as `[Intro]`, `[Verse 1]`, `[Pre-Chorus]`, `[Chorus]`, `[Bridge]`, `[Outro]`. Leave lyrics out to let the model write them, or state `purely instrumental` for no vocals.

```text
A 90-second 1980s synth-pop track in A minor at 118 BPM with warm analog bass, crisp gated snare, shimmering arpeggios and bright female lead vocals. Low-intensity intro, explosive chorus at [0:25 - 0:55], stripped-down bridge, uplifting final chorus.

Lyrics:
[Verse 1]
Neon reflections across the wet asphalt
Midnight radio humming through the glass
[Chorus]
We keep driving past the city lights
Chasing static into the open night
```

## Controls

- `format`: `mp3` (default, 48 kHz stereo 192 kbps MP3) or `wav` (uncompressed 48 kHz stereo 16-bit PCM WAV). Both cost `$0.10` per run.

## Instrumental audio references

- Pass an MP3 or WAV clip with `role: "reference"` (3 seconds minimum, up to about 5 minutes). Only purely instrumental audio is accepted: no vocals, images or video.
- Say explicitly how to use the clip:
  - **Style conditioning** (uses about a 30-second window): `Using the warm acoustic texture and 92 BPM pocket of this reference, compose a new folk song.`
  - **Timeline-locked arrangement**: `Keep this acoustic guitar riff intact on its exact timeline and build a full indie-folk band around it.`
  - **Melodic re-instrumentation**: `Re-perform this solo piano melody on a cinematic string section.`

## Multi-turn editing

- Pass any earlier Lyria 4 output URL with `role: "continue"` to edit that track while preserving the rest of the arrangement. Unlike `reference`, `continue` works on both vocal and instrumental tracks and chains across turns.
- Describe only what changes and what stays locked. Read the previous output's `text` song plan for section labels and timestamps:
  - **Single-stem edits** (one stem per call works best): isolate, add, remove or swap one instrument or vocal (`Replace the synth lead in the second chorus with an electric guitar solo, keeping drums and bass unchanged`).
  - **Inpainting**: target a window (`From [0:45 - 1:05], drop the drums out for an intimate piano breakdown`).
  - **Lyrics**: rewrite specific lines or sections while keeping the melody and groove.
  - **Extend or cover**: append or prepend sections, or restyle the whole song into a new genre.
- You can pass one `continue` output and one instrumental `reference` together when blending a new instrumental clip into an existing track.

## Limits

- Billed at `$0.10` per run, including every edit turn.
- Every output embeds an invisible SynthID watermark and C2PA provenance metadata.
- Named artists are treated only as broad stylistic inspiration; restricted content is refused by safety filters.
- Dense micro-tweaks inside a busy mix, fine mastering tweaks and complex time-signature changes remain weaker than section-level and single-stem edits.

## Sources

- <https://ai.google.dev/gemini-api/docs/music-generation>
