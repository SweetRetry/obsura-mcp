# Scripts

Repo tooling. Common operations are exposed as root `package.json` scripts, so CI and people call the same entry point.

| Script                | Entry point             | Purpose                                                                                                  |
| :-------------------- | :---------------------- | :------------------------------------------------------------------------------------------------------- |
| `agent-skills.js`     | `pnpm skills:check`     | Check the copied skills in `.agents/skills` against their sources; `skills:update` rewrites them         |
| `mcp-skills-check.js` | `pnpm mcp-skills:check` | Check each MCP skill file's line and estimated token budget (warn >200 / 2000, fail >500 / 5000)         |
| `lint-no-comments.js` | `pnpm lint`             | Oxlint JS plugin (`obsura/no-comments`) that forbids all comments in linted source files                 |
| `rules/zod-v4/`       | `pnpm zod:check`        | Reject Zod v3 APIs that v4 deprecated or removed                                                         |
| `rules/stream-media/` | `pnpm stream:check`     | Reject whole-body reads (`.json()`, `.arrayBuffer()` and the like) in generation code; media must stream |
| `mcp-call.js`         | `pnpm mcp:call`         | Call a tool on the local app through the real OAuth flow, signed in through the dev-only `/dev/sign-in`  |
| `rules/dev-only/`     | `pnpm bundle:check`     | Reject a production bundle that carries the dev-only sign-in                                             |
| `rules/doc-links/`    | `pnpm links:check`      | Reject relative Markdown links to files that do not exist, outside the vendored skills                   |

App runtime code stays in `apps/` or `packages/`. Schema changes go through migrations, not scripts.
