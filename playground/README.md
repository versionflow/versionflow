# `@versionflow/playground`

Builds `.playground/` at the repo root: a throwaway monorepo with a `./vf` shim
pointing at the built CLI, for trying VersionFlow by hand.

**Using it is documented in [`website/introduction/playground.md`](../website/introduction/playground.md)** —
that file is the public walkthrough, written for someone evaluating VersionFlow
who has never run it. This file is for people changing the playground itself.

```bash
pnpm playground <preset>          # from the repo root
pnpm playground --from <repo>     # derive the shape of a real monorepo
pnpm playground <preset> --yes    # skip the "replace the existing one?" prompt
pnpm playground:registry          # foreground Verdaccio on :4873
pnpm --filter @versionflow/playground e2e   # this package's own tests
```

Rebuilding resets every file the spec owns, so it asks first when
`.playground/` is already there — `src/rebuild-decision.ts` holds that
decision on its own, away from the I/O, so it can be tested. A non-interactive
run refuses instead of assuming yes.

## Layout

| File                      | Responsibility                                                       |
| ------------------------- | -------------------------------------------------------------------- |
| `scripts/playground.ts`   | Build `.playground/`, write the `./vf` shim, print next steps        |
| `scripts/run-registry.ts` | Foreground Verdaccio on a fixed port for `./vf publish`              |
| `src/presets.ts`          | Named `FixtureSpec`s — the shapes `pnpm playground <name>` can build |
| `src/derive-spec.ts`      | `--from`: scan a real monorepo into a `FixtureSpec`                  |
| `src/rebuild-decision.ts` | Whether replacing an existing `.playground/` needs confirming        |
| `__tests__/`              | Every preset builds and survives `version`; derivation is faithful   |

The fixture machinery itself lives in `@versionflow/test-fixtures`
(`tools/test-fixtures/`), shared with the e2e suite — see its README.

## Adding a preset

Add an entry to the `presets` record in `src/presets.ts` and it is
automatically:

- runnable via `pnpm playground <name>`
- exercised by `__tests__/presets.test.ts`, which builds every named preset and
  asserts `version` exits `0` against it — a preset that stops making sense (a
  changeset naming a package no longer in the flow, a branch the flow isn't
  configured for, …) fails CI instead of just embarrassing whoever tries the
  playground next

Unlike a `--from`-derived spec, a preset should ship a `flows` config (and
usually a pending changeset) so `./vf version` does something immediately,
without an `init` step first.

## Why these scripts don't go through turbo

The root `playground` and `playground:registry` scripts run `turbo build` and
then invoke this package directly, rather than being turbo tasks themselves.

A relative `--from` path has to resolve against the directory the user typed the
command in, and `process.cwd()` can't supply it — the script always runs with
its cwd set to `playground/`. pnpm's `INIT_CWD` does supply it, but only for the
outermost pnpm: routing through turbo makes turbo re-run this package's script
via pnpm from inside `playground/`, which resets `INIT_CWD` to that directory
and silently makes every relative `--from` resolve to the playground package.
The failure is quiet — `@manypkg/get-packages` walks up to the workspace root
and reports the right packages anyway, while the repo's `.versionflow/config.json`
is missed and the fixture comes out config-less.

`pnpm playground` only resolves the root script when run from the repo root, so
in practice a relative `--from` is relative to the repo root. To resolve one
against some other directory, call this package directly from there:

```bash
pnpm --filter @versionflow/playground run playground --from ./sibling-repo
```
