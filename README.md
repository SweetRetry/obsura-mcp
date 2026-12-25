# Obsura

Obsura is a remote MCP server on Cloudflare, served at `https://obsura.sweetretry.dev`, that lets Claude Code run models through ByteDance Ark, Google AI Studio and Tu-zi, with a task log and a cost audit. Most models make images, video or audio; decision models answer typed questions about an input with calibrated probabilities. Built on [void-starter](https://github.com/SweetRetry/void-starter); the model catalog comes from olio-void's `packages/model-providers`, without credits. See [docs/adr/0002-models-beyond-media.md](docs/adr/0002-models-beyond-media.md).

## What it does

- **MCP tools** at `/mcp` (Streamable HTTP): `list_models` (a compact index of the models that are on), `get_model` (model cards: each model's params as JSON Schema, reference rules, questions schema for decision models, price and the name of its skill; also MCP resources at `obsura://models/<model id>`), `run` (a batch of 1 to 6 tasks per call; a client that supports elicitation on protocol 2026-07-28 is sent one confirmation with every task's quote before anything is billed), `get_tasks` (a whole batch in one call), `list_tasks` (searchable log), `cost_report`. The tool list stays fixed as the catalog grows; see [docs/adr/0001-fixed-mcp-tool-surface.md](docs/adr/0001-fixed-mcp-tool-surface.md).
- **MCP skills.** How to prompt each model, and workflows that work on any model, such as `character-sheet`, served through the [MCP Skills extension](https://modelcontextprotocol.io/extensions/skills/overview). In Claude Code they show up as `/obsura:<skill>`. To add one, add `apps/web/src/skills/<name>/SKILL.md`; see [docs/adr/0003-know-how-as-mcp-skills.md](docs/adr/0003-know-how-as-mcp-skills.md).
- **Standard MCP auth.** OAuth 2.1 with PKCE, dynamic client registration and RFC 9728 discovery, served by Better Auth's `mcp()` plugin. Access tokens are JWTs bound to `/mcp`.
- **Allowlisted admins.** Sign-in is Google only, and only the addresses in the `ADMIN_EMAILS` secret get an account or a session. Each admin sees its own tasks and costs.
- **Tasks.** Each request is a row in D1 that moves queued → running → succeeded | partial | failed (`confirming` while a lost run may still deliver). A queue sends each task to its provider, and a cron advances open tasks every minute.
- **Outputs in R2.** Every delivered file is copied to R2 at once and served through Cloudflare's CDN at `files.obsura.sweetretry.dev/<random id>.<ext>`. Decision answers stay on the task and come back inline.
- **Cost audit.** Each task records its quote at submit, its cost for what delivered, provider-reported tokens, the price it used, and runs that may have been billed without delivering. Prices are catalog list prices in USD (CNY at a pinned rate), not invoices.
- **Web.** `/` with the cost audit, `/assets` with every delivered file, where you can delete one or several at once, `/log` with every task, `/models`, `/skills` with the text of each MCP skill, `/connect`, plus `/sign-in` and `/consent`.

## Use it from Claude Code

```sh
claude mcp add --transport http --scope user obsura https://obsura.sweetretry.dev/mcp
```

Then `/mcp` in Claude Code, pick `obsura`, authenticate, continue with Google and allow.

## Develop

```sh
pnpm install
# apps/web/.env: BETTER_AUTH_SECRET, BETTER_AUTH_URL=http://localhost:5173, GOOGLE_CLIENT_ID,
# GOOGLE_CLIENT_SECRET, ADMIN_EMAILS, ARK_API_KEY, TUZI_API_KEY,
# GOOGLE_AI_STUDIO_API_KEY
pnpm --filter web exec void db migrate
pnpm dev
```

The dev server listens on the port in `BETTER_AUTH_URL` and stops if it is taken, since OAuth only works on that origin. Open `/dev/sign-in` to enter the console without Google, and call the MCP tools with `pnpm mcp:call <tool> [json]`. Void has no local queue for TanStack Start, so in dev `run` starts its tasks directly.

## Deploy

```sh
pnpm --filter web exec void secret sync <file with the server values>
pnpm run deploy
```

The Google client needs `https://obsura.sweetretry.dev/api/auth/callback/google` and `http://localhost:5173/api/auth/callback/google` as authorized redirect URIs.

## Brand

The mark is `apps/web/public/icon.svg`, an O drawn as a lens with one light inside. After changing it, render the touch icon again:

```sh
cd apps/web/public
rsvg-convert -w 128 -h 128 --page-width 180 --page-height 180 --left 26 --top 26 --background-color '#14110e' icon.svg -o apple-touch-icon.png
```

## Layout

```text
apps/web/src/routes/mcp.ts                 MCP endpoint
apps/web/src/server/mcp.server.ts          the tools
apps/web/src/skills/                       MCP skills, one folder each
apps/web/src/server/auth/                  Better Auth + MCP token check
apps/web/src/server/generation/            provider calls, task state machine, pricing, views
apps/web/queues/generations.ts             sends queued tasks to providers
apps/web/crons/generations.ts              advances open tasks
packages/model-providers/                  model catalog, params, prices, provider adapters
```
