---
name: gemini-decision-2
description: How to ask Gemini Decision 2 typed questions and read its probabilities. Use before running it to check, sort or score something, such as whether an image shows what its prompt asked for.
---

# Gemini Decision 2

Gemini Decision 2 answers typed questions about one input with calibrated probabilities. It writes no text and makes no media. Use it to check, sort or score things: whether a generated image shows what the prompt asked for, which category a document falls in, how well a clip matches a brief.

## Input

- `prompt` is shared context in plain text. It may be empty when references carry the input.
- `references` are the media every question looks at: images, video, audio or PDF, each a public HTTPS URL of at most 15 MB. Obsura output URLs work as they are.
- `questions` is a map from your own key to a question. Keys are 1 to 64 of `A-Z a-z 0-9 _ -`. The model never sees the keys, so write the whole question in `instructions`. One call takes 1 to 1,000 questions.
- `runs` is always 1. The answer is a probability, so a second run adds nothing.

## Question types

| `type`   | `criteria`                                                           | Answer                                                                                         |
| :------- | :------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------- |
| `noul`   | Optional `{ "true_description": "...", "false_description": "..." }` | `noul`: the probability of yes, 0 to 1                                                         |
| `choice` | An object from option key to description, 2 to 255 options           | `choice`: the likeliest key; `probabilities`: one per option, summing to 1                     |
| `score`  | An array of levels, lowest first, 2 to 255 (2 to 10 works best)      | `score`: the probability-weighted level index, can be fractional; `probabilities` and `legend` |

Every answer also has `confidence`, from 0 to 1. Route low-confidence answers to a person or a second check.

```json
{
  "model": "gemini-decision-2",
  "prompt": "The image was generated for: a red bicycle against a white wall.",
  "references": [{ "url": "https://files.obsura.sweetretry.dev/<id>.png", "mime": "image/png" }],
  "questions": {
    "matches": {
      "type": "noul",
      "instructions": "Does the image show a red bicycle in front of a white wall?"
    },
    "style": {
      "type": "choice",
      "instructions": "Which style is the image?",
      "criteria": {
        "photo": "a photograph",
        "illustration": "drawn or painted",
        "render": "a 3D render"
      }
    },
    "quality": {
      "type": "score",
      "instructions": "Rate the technical quality of the image.",
      "criteria": ["broken", "poor", "fair", "good", "excellent"]
    }
  }
}
```

## Writing questions

- Ask one property per question. "Is it sharp and well lit?" mixes two answers into one number.
- Say what counts. Use `true_description` and `false_description`, option descriptions or level names to settle edge cases before the model meets them.
- Option keys are sorted before evaluation, so their order in the request means nothing. Ties go to the alphabetically first key.
- Pick thresholds from your own labelled examples per question type. Adding or removing sibling questions can move the numbers slightly.
- Decision 2 uses the full range from 0 to 1. Thresholds tuned on Gemini Decision 1 do not carry over.

## Params

- `mediaResolution`: `low` spends fewer tokens per image, video frame or PDF page; `high` reads more detail. `ultra_high` is for images only. Audio ignores it. `auto` leaves it to the model.

## Price

Only input tokens are billed, at $0.10 per million. The shared input is billed once per call, and each question adds its own instructions and criteria. One image with three short questions came to about 1,300 tokens. The quote is the most one call can cost, the full 262,144-token context; the cost is the tokens the provider reports.
