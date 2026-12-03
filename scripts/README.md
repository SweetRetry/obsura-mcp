# Scripts

Repo tooling. Common operations are exposed as root `package.json` scripts, so CI and people call the same entry point.

| Script                | Entry point         | Purpose                                                                                              |
| :-------------------- | :------------------ | :--------------------------------------------------------------------------------------------------- |
| `agent-skills.js`     | `pnpm skills:check` | Check the copied skills in `.agents/skills` against their sources; `skills:update` rewrites them     |
| `guides-check.js`     | `pnpm guides:check` | Check each model prompt guide's line and estimated token budget (warn >200 / 2000, fail >500 / 5000) |
| `lint-no-comments.js` | `pnpm lint`         | Oxlint JS plugin (`obsura/no-comments`) that forbids all comments in linted source files             |

`pnpm e2e` runs `e2e.js` and its Playwright driver `e2e-browser.js` against a disposable local app. Install headless Chromium with `pnpm exec playwright install --only-shell chromium`. Runs write retained evidence to `.verification/` and need no agent-specific browser service. The [verification skill](../.agents/skills/verify-web/SKILL.md) owns launch details, feature coverage and connected journeys for agents.

App runtime code stays in `apps/` or `packages/`. Schema changes go through migrations, not scripts.
