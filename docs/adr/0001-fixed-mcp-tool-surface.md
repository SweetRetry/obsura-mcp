# A fixed MCP tool surface; capabilities grow as catalog data

Decided 2026-12-08.

## Context

Every MCP tool's name, description and input schema sit in the client's context for the whole session, and every result is read in full. The catalog will keep growing: more models, more modes, more params. Before this decision `list_models` returned every model's controls and prices (about 9k characters for 19 models), `generate` listed every param key in its schema, and each result repeated its output URLs as resource links.

## Decision

- The tools are six fixed verbs: `list_models`, `get_model`, `run`, `get_tasks`, `list_tasks`, `cost_report`. A new model, mode or param never adds a tool or a schema field.
- A new operation (edit a video, split an image into layers, upscale) is a mode: its own catalog entry, found in `list_models` by capability.
- Discovery is two-level. `list_models` is a compact index (id, name, modality, capabilities, run price). `get_model` returns model cards on demand: the params as JSON Schema derived from the catalog, reference rules, price and guide. A guide shared by several models is printed once per call.
- An asset guide (a character sheet, for example) belongs to no model, so `get_model` takes its id in `guides`, added 2026-12-25. Printing it on every image model's card would charge every image call for it. A new asset guide adds one enum value and its one-line description.
- `run` takes `params` as a plain record. The server checks it against the model's catalog entry, the same data the card is derived from.
- `generate` was renamed `run` on 2026-12-16, when Obsura became a catalog of models rather than a media site; see [0002](0002-models-beyond-media.md).
- How to use the tools together lives once in the server's `instructions`, not in every tool description.
- Results are JSON text only: no `structuredContent` copy, no resource links that repeat output URLs, numbers rounded to 4 decimal places, or to 4 significant digits below 1 so that a cost of a few microdollars is not shown as 0.

## Considered

- **One tool per model or per operation.** Precise schemas, but the tool list grows with the catalog.
- **Code mode (a search tool plus an execute tool that runs code against an API).** Fits APIs with thousands of operations. Here the operations stay few and the catalog is what grows, so a sandbox buys nothing.
- **A `view_output` tool that returns image previews.** Dropped 2026-12-09: every client in use is an agent with a shell that can download the public output URL and read the image itself.
- **Changing the tool list at runtime (`tools/list_changed`).** Clients cache the list and support varies; the card gives the same precision without it.
