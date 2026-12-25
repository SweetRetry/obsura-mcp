# Obsura

A remote MCP server that runs image, video, audio and decision models, in a Turborepo + pnpm workspace. It deploys one Cloudflare Worker with [Void](https://github.com/voidzero-dev/void) and TanStack Start. See README.md for what it does.

## Where things go

Route content by kind: repo tooling and rule checks → `scripts/`; how to prompt a model, or a workflow on any model → an MCP skill in `apps/web/src/skills/<name>/SKILL.md`.

## Vocabulary

- Read [CONTEXT.md](CONTEXT.md) before discussing requirements, designing or naming code, and use its terms.
- When a discussion adds a term, settles an ambiguity or corrects a meaning, update `CONTEXT.md` right away. This is standing permission, even in a pure discussion, unless the user says not to touch files.
- Record only meanings the user confirmed or that the docs and code show. When usage conflicts with the glossary and it matters for the decision at hand, point out the difference and settle it before updating. Never write a guess into the glossary.
- One or two sentences per entry, covering the meaning and its boundary. Note aliases, and list easily confused words under _Avoid_. `CONTEXT.md` holds current definitions only.

## Architecture

- **Expose every meaningful model capability.** When integrating a provider model, extend Obsura's catalog, input/output model, transport, storage and UI to match the model's real capabilities instead of dropping modes, controls, outputs or multi-turn workflows to fit the existing shape. Keep pure transport plumbing and knobs meaningless to callers internal (such as polling flags, storage toggles or raw provider handles). Deliver media as streamed R2 files and public URLs rather than inline base64 payloads.
- `apps/*` own entry points, composition and app-specific business code. `packages/*` hold only capabilities that several apps or processes already share, never what might be reused someday. Cross package boundaries only through public `exports`.
- `packages/ui` owns each atomic control's **own appearance**: height, padding, radius, color and type come from its variants (`variant` / `size`), while call sites pass only layout classes (margin, width, flex or grid placement) and props. Container and typography slots (`Card*`, `Dialog*`, `Table*`, `Field*`) allow `spacing`, concentric `rounded` or `typography` per the `contracts` in `vite.config.ts`.
- A new look goes where its reuse is: a `cva` variant in `packages/ui/src/components/*` when shared across views, otherwise an app component.
- Changes to `packages/ui/src/styles/globals.css` and `tokens.css` define the workspace-wide theme tokens. The theme is the standard shadcn/ui neutral palette, light only, plus `success` and `warning`. Build hover and soft states from opacity (`bg-primary/80`, `bg-success/10`) instead of new tokens.
- Before building something, check the docs, types and extension points of the dependencies already here. Prefer maintained, production-proven libraries.
- Tests never start or depend on a container runtime. Integration checks that need outside resources run in an explicit integration environment.
- Directory names carry the grouping. Inside a directory that already names the domain, a file name says only its own job: `server/notes.functions.ts`, not `server/server-notes-functions.ts`.
- `*.server.ts` modules are server-only. Server functions (`createServerFn`) live in `*.functions.ts` and may import them; components and `src/lib` never do.

## Rules by trigger

| Trigger                             | Read first                                                                                                           |
| :---------------------------------- | :------------------------------------------------------------------------------------------------------------------- |
| Void: bindings, CLI, config, deploy | [.agents/skills/void/SKILL.md](.agents/skills/void/SKILL.md); its `docs/` live in `apps/web/node_modules/void/docs/` |

## Tech choices

One option per concern. Don't add alternatives. `TECH_CHOICES` in `vite.config.ts` turns the common alternatives into lint errors, so add a row when a concern gets its choice.

- Framework: TanStack Start on Void (framework mode). Bindings come from `void/db`, `void/storage`, `void/ai`.
- Database: D1 through Drizzle. Auth: Better Auth with `mcp()` as the OAuth server for MCP clients.
- Client state: zustand. Toasts: sonner.
- Motion: motion (`motion/react`) or Tailwind CSS transitions.
- Forms: react-hook-form + zod + @hookform/resolvers, rendered with shadcn/ui `Field` and `Controller` (Base UI has no `Form` component).
- Icons: lucide-react (installed in `packages/ui`).
- Dates: dayjs.

## Git

Edit, commit and push directly on `main`, without feature branches or pull requests. Every push deploys to production, so run `pnpm verify` first. Once it passes, pushing is approved: go ahead without asking. A force-push still needs confirmation.

## Verification

- After a code change, `pnpm verify` is the one full gate. Its steps and the day-to-day commands are in the root `package.json`.
- See a change working before you push. With `pnpm dev` running, open `/dev/sign-in` to enter the console as the first `ADMIN_EMAILS` address, and call MCP tools with `pnpm mcp:call <tool> [json]` (`--tools` lists them, `--skills` lists and reads the MCP skills). It takes the same OAuth path as a real client, and `run` bills the real provider. The sign-in exists only in dev builds; `bundle:check` fails if it reaches the production bundle.
- Oxfmt shapes Markdown; markdownlint adds only structural rules (fence languages, heading levels, links), configured in `.markdownlint-cli2.jsonc`. Keep them from overlapping, or the two commands keep rewriting the same file.
- Git hooks come from the root `lefthook.yml` and install with `pnpm install`. They run a fast subset of `pnpm verify` and don't replace CI. Skip them with `git commit --no-verify` or `LEFTHOOK=0`.
