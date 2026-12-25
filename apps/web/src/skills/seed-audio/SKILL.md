---
name: seed-audio
description: How to write a Seed Audio 1.5 script that mixes speech, sound effects and music. Use before running Seed Audio 1.5.
---

# Seed Audio 1.5 prompt guide

Checked 2026-12-03 against the official Volcengine Ark docs. One run returns one MP3 of up to 6 minutes that mixes speech, sound effects and background music.

## What it needs

- **At least one spoken line, written out.** The model adds no lines of its own, and a request for music alone fails. Use a music model from `list_models` for that.
- Everything goes in `prompt`, up to 10,000 characters. The rest is cut off.
- Text inside quotation marks is spoken. Text outside them is direction.

## Writing the script

- Write in the order things are heard: the opening sound, then each voice, effect and music change, then how it ends.
- Describe a speaker before the line: age and gender, pitch, timbre, emotion, pace. Words like "nice" or "premium" do nothing.
- Name sounds by what makes them: "a metal key turning in a lock", not "a door sound". Three to five effects a scene is enough.
- Say that background music stays under the voice. It cannot have singing.
- For exact timing, put `[start:end]` in seconds before a line or a sound, such as `[2.7s:5.7s]`. For a total length, say it: `时长 15 秒`.

```text
舒缓的合成器音乐，音量低于人声。广告播音员（二十五岁左右的年轻女子，声音优雅甜美，普通话，语速慢）说道：[2.7s:5.7s]“美丽的旅程，值得一个璀璨的开始。”结尾响起一段空灵的风铃声。
```

## Languages

Chinese, English, Japanese, Korean, Spanish, Portuguese, French, German, Italian, Dutch, Russian, Polish, Turkish, Arabic, Thai, Vietnamese, Indonesian, Malay and Filipino. Accents work; full Chinese dialects do not.

## References

All use the role `reference`.

| Media | Limit                                                  | Use                                                                               |
| :---- | :----------------------------------------------------- | :-------------------------------------------------------------------------------- |
| Audio | 6 clips, WAV or MP3, 2 to 30 s and up to 15 MB each    | A voice to copy. Name it by its order among the clips: `旁白（@音频1）说道：“……”` |
| Image | 1, with no audio or video beside it                    | A person whose voice the model imagines.                                          |
| Video | 1, MP4 or MOV, 4 to 360 s. Runs with it cost six times | A clip to score and voice. The prompt cannot name it with `@`.                    |

## Sources

- <https://console.volcengine.com/ark/region:cn-beijing/docs/seed-audio-1-5>
- <https://console.volcengine.com/ark/region:cn-beijing/docs/seed-audio-1-5-prompt-guide>
