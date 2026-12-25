# Know-how is served as MCP skills

Decided 2026-12-25.

## Context

Prompt guides were Markdown on the catalog entry, printed at the end of each model card. That tied know-how to one model, so a workflow that works on any image model, such as a character sheet, had no place, and more of those are expected. It also charged every `get_model` call for a guide of up to 2,000 tokens, whether or not the client had read it before.

The MCP Skills extension (`io.modelcontextprotocol/skills`, SEP-2640, final since September 2026) covers this need: a client sees each skill's name and description, and loads its text when a task needs it.

## Decision

- **The catalog holds model data; skills hold know-how.** Every guide is a skill in `apps/web/src/skills/<name>/SKILL.md`. The folder is the registry: adding one changes no tool, schema or list.
- **A model names its skill.** `skill` on the catalog entry appears in `list_models` and the model card, so an agent can load the card and the skill in one turn. The modes of one model name the same skill.
- **The Skills extension is the only way to get a skill.** The MCP SDK lists, digests and serves them. There is no tool that returns skill text, so a client without skill support works from the model card alone.
- **An invalid skill fails the tests.** At runtime the SDK leaves it out with a warning, so that one bad file can't take the endpoint down.

## Considered

- **A `guides` field on `get_model`.** Shipped for an hour. Its schema grew with every guide, and know-how about no model sat in a tool about models.
- **A `get_skill` tool for clients without skill support.** A second path to the same text, kept in every session's context.
- **MCP prompts.** Only the user can start one; the agent has to be able to choose.
