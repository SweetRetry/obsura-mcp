---
name: happywan
description: How to prompt HappyWan video, including shots, sound marks, referenced assets, editing and extending. Use before running HappyWan, HappyWan Edit or HappyWan Extend.
---

# HappyWan prompt guide

Checked 2026-12-22 against Alibaba Cloud Model Studio's HappyWan prompt guide and API reference, Tu-zi's HappyWan guide and this server's adapter. Generates 2 to 45 s clips with sound.

## Pick the entry

| Task                                             | Entry     | References                                               |
| :----------------------------------------------- | :-------- | :------------------------------------------------------- |
| Text, first frame, last frame, or both frames    | base      | `first-frame` and/or `last-frame`, nothing else          |
| New clip from reference images, videos or audio  | base      | `reference`: up to 50 images, 10 videos, 10 audio clips  |
| Change an existing video, picture or sound       | `:edit`   | the source video, plus optional images, videos and audio |
| Continue a video, or fill the gap between videos | `:extend` | videos only, up to 10                                    |

- Reference videos total at most 45 s, and so do audio clips; each is 2 to 45 s. Videos are MP4 or MOV, audio is WAV or MP3.
- Seconds of input video are billed on top of output seconds, so such a run has no quote, and Obsura cannot record its cost.
- `:edit` sets its own length from the source. Extending forward or backward returns only the new part, and `duration` is its length. Extending both ways returns the whole clip, and `duration` is the total.
- Put ratio, resolution, duration, audio and watermark in `params`. `lastFrame: true` also returns the final frame as an image, ready to be the next clip's `first-frame`.

## Formula

- **Basic:** subject + scene + action or event + references. `一只橘猫沿着雨后的石板路跑向屋檐，镜头从侧面跟拍。`
- **Full control:** summary + what each reference is for + overall setting (scene, subject, look, global rules) + shot list.
- Use concrete pictures, not adjectives. For "tense", write `人物挤在画面左侧，右侧大半是漆黑的走廊`.

## Referencing assets

Assets are numbered in order within each kind: `@图1`, `@视频1`, `@音频1`. Say what each one controls and what to ignore.

| Goal                 | Write                                                 |
| :------------------- | :---------------------------------------------------- |
| Keep a person's look | `女主的外貌和发型参考 @图1，不参考原图的服装和背景`   |
| Borrow only motion   | `递伞动作参考 @视频1，不参考视频中的人物、场景和原声` |
| Borrow only camera   | `镜头 2 参考 @视频1 中第 2 至 5 秒的运镜`             |
| Borrow only a voice  | `女主的说话音色参考 @音频1，不使用原台词和音乐`       |
| Key frames in order  | `以 @图1-@图7 为关键帧，生成一个视频`                 |

## Shots and rhythm

- One shot = camera position + what happens + framing and move. One move = starting picture, direction and speed, where it stops.
- Number the shots or use time ranges (to 0.1 s) that join end to end, and name each cut or transition. State shared characters, props and style once at the top.
- Give each range time for its action and lines. Too much content rushes speech and drops beats.
- Many short shots for fast beats, few long ones for slow beats. Tension often comes from a pause, not from cutting.
- Emotion: situation, trigger, then one or two visible reactions with their size and pace. Action: name the key moves, their direction and force, and what the hit does.

## Sound marks

| Mark   | Use                                   | Example                            |
| :----- | :------------------------------------ | :--------------------------------- |
| `「」` | spoken line, after speaker and tone   | `店员轻声说：「送给重要的人吧。」` |
| `{}`   | sound effect                          | `{远处传来一声闷雷}`               |
| `<>`   | non-verbal voice                      | `「<抽泣>我没事……真的。」`         |
| `""`   | on-screen subtitle, with its position | `画面底部字幕 "三年后"`            |

Say which sound leads (`台词清晰，音乐音量低于人声`). Exclude plainly: `无字幕`, `无BGM`, `不要切镜`.

## Editing and extending

- **Edit:** `编辑 @视频1`, then the change, then what stays the same. Time it by timestamp (`0–5 秒…`), shot (`将镜头 3 中的西装改为裙子`) or event (`在男人站起身时…`).
- **Extend:** `基于 @视频1 向后延长`, `向前延长`, or `双向延长，向前延长 3 秒，向后延长 5 秒`, then what happens.
- **Fill a gap:** `补齐 @视频1 和 @视频2 的中间部分`.

## When a result is off

- **Rushed or missing lines:** shorten them or lengthen the clip, and ask for a slow pace with pauses.
- **Mixed or weak style:** put the style first with one or two visible traits, and say it covers people, props and scene.
- **Things change between shots:** use one name per character or prop, and say who holds what and when that changes.
- **Reference leaks in:** state what to leave out: `只参考人物发型，不沿用原服装和背景`.

## Example

```text
10 秒竖屏喜剧短视频。厨房里，一只橘猫偷吃桌上的鱼，被主人抓了个正着。写实，柔和窗光，无字幕、无BGM。
镜头1（0-4s）：平视，固定镜头。橘猫跳上餐桌，左右张望，低头叼住一条煎鱼。全身中景。{爪子落在木桌上的轻响}
镜头2（4-7s）：视线切，猫的视线高度仰拍。主人拎着购物袋站在门框里，低头盯着它。{购物袋窸窣一声}，随后一片安静。
镜头3（7-10s）：平视，固定镜头。橘猫慢慢松口，把鱼推回盘子，端正坐好，眨了眨眼。主人无奈地说：「又是你。」
```

## Sources

- <https://help.aliyun.com/zh/model-studio/happywan-video-generation-prompt-guide>
- <https://help.aliyun.com/zh/model-studio/happywan-video-generation-api-reference>
- <https://api.tu-zi.com/docs/api/video-happywan>
