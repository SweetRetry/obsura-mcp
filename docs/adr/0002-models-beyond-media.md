# The catalog holds models beyond media

Decided 2026-12-16.

## Context

Obsura began as a media server: every model made images, video or audio, and every run delivered files to R2. It is now a catalog of models from several providers, and the first one that makes no media is Gemini Decision 2. It reads one input and answers up to 1,000 typed questions with calibrated probabilities. Text models are expected next.

The media shape ran through every layer: `modality` had three values, an Output was always a file, a run without files failed, and `params` held only flat controls.

## Decision

- **Modality is what a model delivers.** `image`, `video` and `audio` deliver Outputs, files in R2. `decision` delivers Answers. A later modality adds its own branch the same way: a capability set, an input check, a run shape and a view.
- **The tools stay six fixed verbs.** `generate` is renamed `run`, because not every model generates. A new modality still adds no tool.
- **A modality's own ask is its own task field.** Decision models take `questions` beside `prompt`, `params` and `references`, checked by the catalog and stored in their own column. `params` stay flat controls with one widget each.
- **Answers live on the run.** They are small, the caller reads them directly, and `run` returns them inline. Submit refuses questions whose answers could outgrow what one row holds.
- **A token-priced model with an uncountable input quotes its ceiling.** Decision 2 quotes its full context window at list price, about $0.026, so batches pass the auto-approve limit. The cost is the tokens the provider reports.
- **The catalog model is `Model`, not `MediaModel`.** `MediaModality` names only the media an output or a reference carries.

## Considered

- **Answers as a JSON output file in R2.** Keeps "a run delivers files", but every caller would download a few kilobytes it could have had inline.
- **A schema per model, with the core knowing nothing.** The most open, but it drops the shared param keys, reference rules and prices that let agents compare models.
- **Questions inside `params`.** Params are controls with defaults and widgets; questions are the ask itself and have neither.
- **No quote for decision tasks.** Every call, typically a hundredth of a cent, would wait for a confirmation.
