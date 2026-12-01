<!-- convex-ai-start -->

This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read
`web/src/convex/_generated/ai/guidelines.md` first** for important guidelines on
how to correctly use Convex APIs and patterns. The file contains rules that
override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running
`npx convex ai-files install`.

<!-- convex-ai-end -->

## Repository layout

`web/` portal (SvelteKit + Convex in `web/src/convex`), `desktop/` Tauri Companion, `crates/` Rust parser/analyzer,
`addon/` in-game addon, `docs/` documentation (start with `docs/README.md`). Run portal commands from `web/`.

**Before any change read `docs/RULES.md`** (privacy, data sources, addon/Companion/Convex invariants, secrets,
checks, releases). Security rules: `docs/SECURITY.md`. Docs describe the current state – update the relevant
section instead of appending dated notes.

## UI (portal and Companion)

Every UI change follows **`docs/UI-PRAVILNIK.md`** (read §0 first – WowCompany exceptions). For a larger rework use the
`ui-prenova` skill; the last audit and its checklist are in `docs/REVIZIJA.md`.

1. Search before writing: shared pieces live in `web/src/lib/` (`format.ts`, `motion.ts`, `tones.ts`,
   `components/common/` – `EmptyState`, `LoadingBlock`, `StatTile`, `ResultBadge`). Don't duplicate.
2. One source per piece of data (one `useQuery` per block / one Tauri command); never show the same value twice on a screen.
3. Tokens only: no hex/`rgb()`, no Tailwind palette colours (`text-red-300`), no arbitrary sizes (`text-[11px]`),
   no `font-bold`. Game colours are tokens too (`--class-*`, `--quality-*`, `--parse-*` via `lib/wow.ts`).
4. Charts: shadcn `chart` + LayerChart (`--chart-1…5`, class colours for heroes). Animations: `motion` via
   `lib/motion.ts`, always respecting `prefers-reduced-motion`.
5. Leave `components/ui/*` (shadcn) alone unless needed – the chart tooltip has two small additions (`valueFormatter`, `sort`).
6. Don't remove functionality while reworking UI; the Companion works offline (local fonts/icons, no CDN).
7. Checks: `cd web && bun run check && bun test tests/`, `cd desktop && bun run check`.
