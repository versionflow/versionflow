# `@versionflow/test-fixtures`

Disposable monorepos on disk, plus a runner that drives the **built** CLI
(`packages/cli/dist/index.js`) against them as a real subprocess. Nothing here
imports the CLI: a `versionflow` run owns the process (`index.ts` parses
`process.argv` when it is loaded, commands end through `process.exit`, the
colour level is set once), which behaves correctly for one invocation but not
for many sharing a process, so the only faithful way to exercise it is to run
it the way a user does.

Shared with two consumers:

- `e2e/` — the automated end-to-end suite
- `playground/` — the hand-driven `.playground/` sandbox

## Entry points

This package is consumed through its `exports` map.

| Import                                 | Contents                                                                      |
| -------------------------------------- | ----------------------------------------------------------------------------- |
| `@versionflow/test-fixtures/fixture`   | `FixtureSpec` and friends, `buildFixture`, `packageManagerProfiles`, `runGit` |
| `@versionflow/test-fixtures/cli`       | `runCli`, `startCli` (signal a run in progress), `CliResult`, `CLI_ENTRY`     |
| `@versionflow/test-fixtures/repo`      | `createRepo` (vitest-scoped), `createRepoFrom`, and the `Repo` handle         |
| `@versionflow/test-fixtures/verdaccio` | `startRegistry` — a hermetic Verdaccio instance                               |

## Layout

| File                                      | Responsibility                                                                                                                |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `src/fixture/fixture-spec.ts`             | `FixtureSpec` — the declarative input type                                                                                    |
| `src/fixture/build-fixture.ts`            | Spec → materialized directory. No vitest import, so scripts can use it                                                        |
| `src/fixture/package-manager-profiles.ts` | Per-package-manager workspace root + registry config writers                                                                  |
| `src/fixture/run-git.ts`                  | Thin `git` invoker with a pinned commit identity                                                                              |
| `src/run-cli.ts`                          | Subprocess runner for the built CLI                                                                                           |
| `src/repo/repo.ts`                        | `Repo` — `run`, `version`, `pkgJson`, `changelog`, `flowState`, `changesets`, `readChangesets`, `snapshot`, `checkout`, `git` |
| `src/create-temp-dir.ts`                  | A temp dir removed when the current test finishes (kept with `VF_E2E_KEEP=1`)                                                 |
| `src/repo/create-repo.ts`                 | `createRepo` — `buildFixture` into a temp dir with vitest-registered cleanup                                                  |
| `src/verdaccio-server.ts`                 | Start/stop a Verdaccio instance                                                                                               |
| `__tests__/`                              | The harness testing itself: fixture materialization, `Repo` helpers, `runCli`                                                 |

```bash
pnpm --filter @versionflow/test-fixtures e2e   # its own tests (needs a built CLI)
pnpm --filter @versionflow/test-fixtures build
```

## Building a fixture

`createRepo` is the entry point almost every test uses: give it a
`FixtureSpec`, get back a `Repo` handle, and the fixture is cleaned up when the
test ends.

```ts
import { createRepo } from '@versionflow/test-fixtures/repo';

const repo = await createRepo({
  packages: {
    app: { version: '1.0.0', deps: { ui: '^1.0.0' } },
    ui: { version: '1.0.0' },
  },
  flows: {
    stable: { type: 'stable', include: ['app', 'ui'], releaseBranch: 'main' },
  },
  changesets: {
    stable: [
      {
        bumpType: 'minor',
        packages: ['ui'],
        changelogCategoryLabel: 'Feature',
      },
    ],
  },
  branch: 'main',
});

const result = await repo.run(['version']);
expect(result.exitCode).toBe(0);
expect(await repo.version('ui')).toBe('1.1.0');
```

Every package in a `FixtureSpec` is named with a **short name** (`app`, `ui`) —
plain, unscoped, and shared across every fixture that uses it. The builder
scopes it into a unique published name (`@vf-<random>/app`) on the way to disk,
so two fixtures never collide even if both call a package `app`. `Repo`'s
helpers all take the short name — you write against `app`, never against the
scoped name the CLI actually sees. Use `repo.packageName('app')` on the rare
occasion you need the real one (checking a dependency specifier in a
`package.json`, say).

Fixtures ship a `.gitignore` covering `node_modules` and `.npm-cache`, plus
whatever the caller adds via the spec's `gitignore`. It is load-bearing rather
than tidy: the builder ends with `git add -A`, so anything generated and not
ignored joins the fixture's commit and `repo.snapshot()`: the `node_modules`
links described below, for one. Building over a used fixture — the
playground's `--keep` — otherwise commits npm's whole cache directory along
with it.

Packages that depend on each other are symlinked into each other's
`node_modules`. Nothing installs a fixture, but `pnpm publish` resolves a
`workspace:` specifier by reading the _installed_ dependency's version and
fails with ERR_PNPM_CANNOT_RESOLVE_WORKSPACE_PROTOCOL without one — a plain
symlink to the sibling directory is all it needs. That is what lets a fixture
keep saying `workspace:*`, which the version command's dependent-bump rule
reads, and still publish.

A spec can carry pnpm's `catalog` and `catalogs`, and dependency specifiers
may then say `catalog:` / `catalog:<name>`. Under the pnpm profile both are
written to `pnpm-workspace.yaml` and the specifiers are left alone, matching
the scanned repo; under a profile with no catalog support the ranges are
inlined into the manifests instead, so the fixture is publishable either way.
A `catalog:` specifier with no matching entry fails the build with the
dependency's name, rather than becoming pnpm's
ERR_PNPM_CATALOG_ENTRY_NOT_FOUND_FOR_SPEC at publish time.

Packages default to `packages/<name>` (slashes in a scoped literal name
flattened to `__`). Give a package a `dir` to put it somewhere else —
`apps/web`, `libs/shared/ui` — and the workspace globs written to
`pnpm-workspace.yaml` / `workspaces` follow. That is how the playground's
`--from` keeps the layout of the repo it scanned. `fixture.packageDir(name)`
is the absolute path wherever it landed.

`repo.snapshot()` reads every file in the fixture into a `{ path: contents }`
map — useful for asserting nothing changed at all (a branch-gating rejection, a
rolled-back failure) without listing every file by hand.

Each fixture gets a fresh temp directory, deleted when its test finishes. Set
`VF_E2E_KEEP=1` to keep it for inspection after a failure — the test logs where,
and nothing deletes it for you afterwards:

```bash
VF_E2E_KEEP=1 pnpm --filter @versionflow/e2e exec vitest run __tests__/version/rollback.test.ts
# stdout: kept fixture: /var/folders/.../T/vf-e2e-XXXXXX
```

## Adding a package manager profile

`src/fixture/package-manager-profiles.ts` exports one `PackageManagerProfile`
per supported manager (`pnpm`, `npm` and `yarn`), each responsible for
writing a workspace root `package.json` (plus any manager-specific file — pnpm
needs `pnpm-workspace.yaml`; npm's `@manypkg/get-packages` needs a lockfile to
recognize a workspace at all, hence the empty `package-lock.json` stub) and its
registry config: `.npmrc` for npm and pnpm, `.yarnrc.yml` for Yarn Berry, which
never reads `.npmrc` (registry, `unsafeHttpWhitelist` for the plain-http
Verdaccio, a dummy `npmAuthToken`). A profile may also add `.gitignore` entries and a
`finalize` step that runs before the fixture's commit — the Yarn profile runs
`yarn install` there, since `yarn npm publish` refuses an uninstalled
workspace. Building a Yarn fixture therefore needs `yarn` on `PATH`; see
`e2e/README.md`.

Adding a manager means:

1. A new `PackageManagerProfile` entry in `packageManagerProfiles`, keyed by a
   new `PackageManagerName`. The playground's `--from` derivation and its
   `--package-manager` flag both read their accepted values from
   `Object.keys(packageManagerProfiles)`, so neither needs a separate update — a
   profile missing from that object is rejected by both automatically.
2. An entry in the CLI's own package-manager detection/adapter code (outside
   this package) — the fixture profile only controls what gets written to
   _disk_; publishing still goes through the CLI's real adapter.
3. Adding the new name to the e2e suite's
   `__tests__/publish/adapter-contract/adapter-contract.test.ts`. That step is
   deliberately manual — see `e2e/README.md`.

## Registry hermeticity

`startRegistry` runs a real Verdaccio instance. Four things keep it honest,
and all four are load-bearing:

- **Every fixture gets an `.npmrc`, publishing or not.** Without one a fixture
  inherits the machine's own registry — npmjs.org in practice — so `publish`
  would query, and could push to, the real registry. Fixtures with no
  `registryUrl` are pointed at `http://127.0.0.1:1/`, a privileged port that
  is never bound, so the connection is refused immediately.

- **`uplinks: {}`.** Verdaccio's default config proxies unknown packages to
  npmjs.com. Without this, "does the registry have this fixture package?" would
  depend on the network and on what the real npm registry happens to say about a
  name a test made up.
- **A unique scope per fixture.** `buildFixture` generates a fresh
  `@vf-<random>` scope for every fixture (unless `useLiteralPackageNames` is
  set — the playground and a few publish tests use that, to keep the names
  they were given). Fixtures running concurrently against one registry can never collide.
  The `.npmrc` pins every scope the fixture's packages actually use, which is
  the generated one in the usual case and the scanned repo's real scopes under
  `useLiteralPackageNames`.
- **A redirected npm cache.** Each fixture's `.npmrc` points `cache=` at a
  directory inside the fixture. Without it, npm's aggressive metadata caching
  would let one fixture's `npm view` serve another's stale answer, and the
  developer's real `~/.npm` would fill with throwaway packages.

`runCli` also strips every `npm_config_*` and `YARN_*` variable from the child environment.
npm's env config outranks a fixture's `.npmrc`, so a contributor's own
`npm_config_registry` would otherwise redirect publishes away from the fixture
registry and make hermeticity depend on whose machine it runs on.
