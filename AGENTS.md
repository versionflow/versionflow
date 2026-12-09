# AGENTS.md

VersionFlow is a CLI (`versionflow`) that manages package versions and multi-stage release flows in a monorepo: changesets (markdown files with YAML front matter) become version bumps, changelog entries and a publish. `packages/cli` (`@versionflow/cli`) is the bin; `packages/config` (`@versionflow/config`) reads and validates `.versionflow/config.json` and the flow-state files. The repo is a pnpm workspace driven by turbo; the other workspaces are listed in `ARCHITECTURE.md`.

## Commands

Run from the repo root unless noted.

```bash
pnpm install
pnpm build            # tsc to each package's dist/
pnpm lint             # ESLint, then lint:deps (import rules), lint:arch (architecture self-check), lint:unused (knip)
pnpm check-types
pnpm test             # unit tests in every package
pnpm e2e              # builds, then runs e2e/, tools/test-fixtures and playground suites
pnpm prettier:check   # or prettier:fix
pnpm docs:dev         # the VitePress site in website/
pnpm playground <preset|--from <repo>>   # throwaway monorepo in .playground/
```

- One package's tests: `pnpm --filter @versionflow/cli test` starts vitest in watch mode in a terminal; use `pnpm --filter @versionflow/cli exec vitest run <file-pattern>` or `... vitest run -t "<test name>"` for a single pass.
- One e2e project: `pnpm --filter @versionflow/e2e e2e --project <name>` (no build step; see `e2e/README.md`).
- Run the CLI: `pnpm build`, then `pnpm --filter @versionflow/cli cli <command>`. There is no TypeScript runner for the CLI; it always runs from `dist/`, and so do e2e and the playground. A stale build gives confusing failures.

## Conventions

- Dependency versions live in the pnpm catalog in `pnpm-workspace.yaml`; package manifests use `catalog:`. Add or bump versions there.
- Pure ESM with `module: NodeNext`: relative imports end in `.js`, also from `.ts` sources. Only `website/` (Bundler resolution) uses extensionless imports. Cross-package imports use the package name.
- `import type` for type-only imports (`consistent-type-imports` is an error), as a statement of its own: no `type` specifier inside a value import.
- A module-level constant that holds plain data is UPPER_SNAKE_CASE; an object that carries behaviour (a zod schema, a formatter object such as `tokens`, a class instance, a mock) keeps its camelCase name.
- No `any`, and no `@ts-ignore`, `@ts-expect-error` or `@ts-nocheck`.
- TypeScript is strict with `noUncheckedIndexedAccess` and `noPropertyAccessFromIndexSignature`; ESLint uses `strictTypeChecked`.
- One value export per file, plus any types that go with it; the file name is the value's name in kebab-case (`canPrompt` in `can-prompt.ts`). Only a module's `index.ts` re-exports, and it does nothing else.
- Inside a file: imports, local constants, local types, the exports, then local helper functions. What only one file uses stays in that file, unexported.
- Tests are vitest, colocated in `__tests__/` next to the code they cover. `<name>.test.ts` tests `<name>.ts` and nothing else: it writes inputs and expected values as literal data, mocks only code that does effects (never domain code), and covers input, output and side effects, not internals. A helper function in a test file is a warning sign. See `ARCHITECTURE.md#tests`.
- A comment on a function states its contract, not why it exists; reasons belong in `ARCHITECTURE.md` or the website. Docs describe the tool as it is and never refer to plans or internal documents.

## Architecture

Read `ARCHITECTURE.md` before adding or moving code. Code in `packages/cli/src`, `packages/config/src` and `packages/action/src` is one of four kinds:

- **Domain** (`domain/`): pure computation, data in and data out; problems are returned as values.
- **Effects** (`effects/`): one kind of outside-world access each (fs, git, package manager, process, terminal).
- **Workflows** (`workflows/`): sequences where deciding and acting interleave.
- **Commands** (`commands/`): flags, prompts, reporting and the exit code.

`pnpm lint` enforces the import rules, side-effect ownership, one value export per file (types may accompany it), that only `index.ts` re-exports, that workflows never log or exit, and that no file has a top-level `let` or `var`; each violation message says how to fix it. Fix the code; never silence a rule. Inline ESLint comments are inert in every workspace and fail the self-check. The enforcement files (`.dependency-cruiser.cjs`, `scripts/architecture/**`, `tools/eslint-config/**`, `packages/*/eslint.config.mjs`, `knip.json`, the `lint*` scripts in `package.json` and `.github/workflows/ci.yml`) are not to be loosened to make a change pass; the list is kept in `scripts/architecture/README.md`.

## Behaviour rules

- Version-bump rules are specified in `website/concepts/version-bump-rules.md`. Read it before touching `packages/cli/src/domain/versions`; its tests encode the rules.
- CLI output is pinned by characterization tests in `e2e/__tests__/characterization` (exact stdout, stderr, exit code and written files, as inline snapshots). A snapshot change is a behaviour change: make it only on purpose, and say so.
- Only commands log and exit. Use `logger` from `effects/terminal` and the helpers in `effects/process`; never `console` or `process.exit`.
- Flags answer the matching prompts. A command prompts only for what its flags left open and only when `canPrompt` allows it; otherwise it reports every missing option at once with `formatOptionProblems`. `init` is the exception: without prompts it needs `--yes --release-branch <branch>`.
- A changeset either sets `bumpType` and `changelogCategoryLabel` together, or sets `excludeFromChangelog: true` and neither; `packages` is always required. The schema is `packages/cli/src/domain/changesets/changeset-front-matter-schema.ts`.

## Before you finish

Run what CI runs (`.github/workflows/ci.yml`), in this order:

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm lint
pnpm check-types
pnpm test
pnpm prettier:check
pnpm e2e
```

A pull request description follows `.github/pull_request_template.md`; see [CONTRIBUTING.md](CONTRIBUTING.md#pull-requests).
