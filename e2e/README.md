# `@versionflow/e2e`

The end-to-end suite for the VersionFlow CLI. Every test here spawns the
**built** CLI as a real subprocess against a real, disposable git repo on disk.
The `action` project spawns the built GitHub Actions of `packages/action`
instead, and those run the built CLI.

The machinery that builds those repos and runs the CLI is
`@versionflow/test-fixtures`; this package is only the tests plus the registry
wiring they need. The hand-driven sandbox that shares the same machinery is
`@versionflow/playground`.

## Layout

| File                                                              | Responsibility                                                                                                                                                                                    |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vitest.config.ts`                                                | Eight projects: `version`, `status`, `validate`, `changeset`, `init`, `characterization` (no registry), `action` and `publish` (Verdaccio `globalSetup`)                                          |
| `src/registry/global-setup.ts`                                    | Starts one Verdaccio instance per run for the `publish` and `action` projects                                                                                                                     |
| `src/registry/registry-url.ts`                                    | `inject`s that instance's URL into a test                                                                                                                                                         |
| `src/yarn/global-setup.ts`                                        | Checks Corepack can run the Yarn fixtures' pinned Yarn before the `publish` project starts                                                                                                        |
| `bin/yarn`                                                        | `yarn` shim on the `publish` project's `PATH`: `exec corepack yarn "$@"`                                                                                                                          |
| `src/registry/fetch-package-metadata.ts`                          | Reads a package straight from the registry — proof a publish landed                                                                                                                               |
| `src/publish-repo.ts`                                             | `createRepo` with the run's registry (or a deliberately unreachable one)                                                                                                                          |
| `__tests__/version/*.test.ts`                                     | One file per `version` rule family                                                                                                                                                                |
| `__tests__/status/*.test.ts`                                      | `status` — the preview matches `version`, the JSON contract, rejections                                                                                                                           |
| `src/parse-status-report.ts`                                      | The `status --json` contract type and parser the `status` tests assert against                                                                                                                    |
| `__tests__/validate/*.test.ts`                                    | `validate` — each check on a non-release branch, the JSON contract                                                                                                                                |
| `src/parse-validate-report.ts`                                    | The `validate --json` contract type and parser the `validate` tests assert against                                                                                                                |
| `src/parse-version-report.ts`                                     | The `version --json` contract type and parser: the status report plus the files touched                                                                                                           |
| `src/parse-changeset-report.ts`                                   | The `changeset --json` contract type and parser                                                                                                                                                   |
| `src/read-publish-report.ts`                                      | The `publish --report-file` contract type and reader the `publish` tests assert against                                                                                                           |
| `__tests__/changeset/*.test.ts`                                   | `changeset` driven by flags: written files, rejections                                                                                                                                            |
| `__tests__/init/*.test.ts`                                        | `init --yes`: the default config, rejections                                                                                                                                                      |
| `__tests__/characterization/*.test.ts`                            | Exact stdout, stderr and exit code of the CLI's error scenarios, and the exact contents of the files `version`, `init`, `changeset` and `publish --report-file` write, pinned as inline snapshots |
| `src/normalize-cli-result.ts`                                     | Makes a `CliResult` machine-independent (`<repo>`, `@vf-<scope>`) and rejects ANSI colour                                                                                                         |
| `src/normalize-scope.ts`                                          | Replaces the generated package scope in any text (`@vf-<scope>`)                                                                                                                                  |
| `src/run-normalized.ts`, `src/run-all-normalized.ts`              | Run the CLI in a repo, once or once per argument list, and normalise the result                                                                                                                   |
| `src/diff-snapshots.ts`                                           | The files written and removed between two `repo.snapshot()` trees                                                                                                                                 |
| `src/write-flow-files.ts`                                         | Writes files (or directories) into a flow's `.versionflow/<flow>` folder                                                                                                                          |
| `src/create-private-app-repo.ts`, `src/create-drifted-repo.ts`    | Repo setups several characterization files share                                                                                                                                                  |
| `__tests__/publish/plan/*.test.ts`                                | Package-manager-agnostic publish behaviour                                                                                                                                                        |
| `__tests__/publish/snapshot/*.test.ts`                            | `publish-snapshot`: selection, registry override, dist tags, repo untouched, report file                                                                                                          |
| `__tests__/publish/adapter-contract/*.test.ts`                    | Per-adapter contract, `describe.each` over every supported package manager                                                                                                                        |
| `__tests__/publish/yarn-berry/*.test.ts`                          | Yarn Berry specifics: `workspace:` rewriting after `version`, the `publish-snapshot` registry override                                                                                            |
| `src/normalize-publish-result.ts`                                 | `normalizeCliResult` for a publish that reaches the package manager: its own lines, the registry URL and snapshot versions are replaced                                                           |
| `src/fail-publish-of.ts`                                          | Makes one package's publish fail with a `prepublishOnly` that exits 1                                                                                                                             |
| `src/path-exists.ts`                                              | Whether a path exists, for "no report file was written" checks                                                                                                                                    |
| `src/registry/published-versions.ts`, `src/registry/dist-tags.ts` | A package's versions and dist-tags on the run's registry                                                                                                                                          |
| `src/hold-lib-publish.ts`                                         | Holds a package's publish in a lifecycle script until the test releases it, and cleans up every process the test started                                                                          |
| `src/processes/*.ts`                                              | The process tree from `ps`: descendants and children of a pid, and which pids still run (a zombie counts as gone)                                                                                 |
| `src/wait-for.ts`                                                 | Polls a condition until it holds or a timeout passes                                                                                                                                              |
| `__tests__/action/*.test.ts`                                      | The built `release-pr` and `publish` actions against the real CLI, git, the run's registry and a GitHub API stub; the built `release` entry against bare repositories                             |
| `__tests__/action/bundle.test.ts`                                 | The action bundles built twice: the same bytes each time, imports of Node built-ins only, a licence for every bundled package                                                                     |
| `__tests__/action/definitions.test.ts`                            | The `action.yml` files run as a runner would: every input reaches the step, every output is read back                                                                                             |
| `__tests__/action/prerelease-stage.test.ts`                       | The built actions on a prerelease stage branch: one release pull request, each change released once                                                                                               |
| `__tests__/action/release.test.ts`                                | The built `release` entry against bare repositories: plan and apply, the exact tag and the major tag                                                                                              |
| `src/action/run-action.ts`                                        | Runs a built action entry file as a runner would and reads the outputs it wrote                                                                                                                   |
| `src/action/run-action-definition.ts`                             | Runs the step of an `action.yml` as a runner would, with its inputs and defaults, and returns the declared inputs and outputs                                                                     |
| `src/action/run-in-runner.ts`                                     | Runs a command with the runner variables both of the above set, and reads the outputs it wrote                                                                                                    |
| `src/action/start-github-stub.ts`                                 | An in-memory GitHub API on `node:http` that records every request                                                                                                                                 |
| `src/action/add-bare-origin.ts`                                   | Gives a fixture a bare `origin` with its branch pushed (`main` by default)                                                                                                                        |

## Running it

```bash
pnpm e2e                                               # from the repo root: builds, then runs every suite
pnpm --filter @versionflow/e2e e2e                     # just this package, no build step
pnpm --filter @versionflow/e2e e2e --project version   # only the version suite
pnpm --filter @versionflow/e2e e2e --project changeset # only the changeset suite
pnpm --filter @versionflow/e2e e2e --project init      # only the init suite
pnpm --filter @versionflow/e2e e2e --project publish   # only the Verdaccio-backed publish suite
pnpm --filter @versionflow/e2e e2e --project action    # only the GitHub Actions suite
pnpm --filter @versionflow/e2e exec vitest run __tests__/version/stable-bumps.test.ts
```

`pnpm e2e` always builds first (`turbo`'s `e2e` task depends on `^build`) — the
suite runs the CLI's `dist/`, so a stale build produces confusing failures that
have nothing to do with your change. It fans out to `@versionflow/test-fixtures`
and `@versionflow/playground` too, which have their own suites.

## Adding a test

Start from `@versionflow/test-fixtures`' README — `createRepo`, the `Repo`
handle, short names, and `VF_E2E_KEEP` are all documented there. A `version`
test needs nothing else:

```ts
import { createRepo } from '@versionflow/test-fixtures/repo';
```

A `publish` test uses `createPublishRepo` instead, which points the fixture at
the run's Verdaccio instance, and asserts against the registry rather than
against the CLI's stdout:

```ts
import { createPublishRepo } from '../../../src/publish-repo.js';
import { fetchPackageMetadata } from '../../../src/registry/fetch-package-metadata.js';

const repo = await createPublishRepo({ ...spec });
const result = await repo.run(['publish', '--yes']);

expect(result.exitCode).toBe(0);
const metadata = await fetchPackageMetadata(repo.packageName('app'));
expect(metadata['dist-tags']).toMatchObject({ latest: '1.1.0' });
```

Asserting on the registry rather than on the plan summary is the point: the
summary prints the same package name whether it published it or skipped it, so a
test that only reads stdout can pass without anything reaching the registry.

The CLI never has a TTY under `runCli`, so `changeset` and `init` tests always
take the non-interactive path: every answer must come from a flag, and a
missing one is an error rather than a prompt. Read a written changeset back with
`repo.readChangesets(flow)` — its `frontMatter.packages` holds real (scoped)
names, so compare against `repo.packageName(...)`.

## Characterization tests

`__tests__/characterization/` pins the exact output (stdout, stderr, exit code)
of the CLI's error scenarios, and (`files.test.ts`) the exact contents of the
files `version`, `init`, `changeset` and `publish --report-file` write, as inline
snapshots, so a refactor cannot change or reorder them unnoticed. Only an intended output change may update a snapshot, in
the same commit, and the PR description says so. Never run `-u` across the
project; update the one snapshot you meant to change. Run it with
`pnpm --filter @versionflow/e2e e2e --project characterization`.

The snapshots run without colour, and `normalizeCliResult` refuses any escape
code. `colour.test.ts` is the one file that keeps them: it normalises through
`normalizeColouredCliResult`, which writes each escape as the literal `<ESC>`,
pins one coloured run per scenario and relates the other colour modes
(`NO_COLOR`, `FORCE_COLOR`, chalk's own sniffing on a pipe) to it or to the
plain run. `working-directory.test.ts` pins how the CLI fails when its working
directory was removed before it started: which error wrapper prints the
`ENOENT`, on which stream, with which exit code.
`no-interactive.test.ts` pins that `--no-interactive` is accepted before and
after every command, and that without a terminal it changes nothing.

## Yarn

Yarn fixtures (`packageManager: 'yarn'`) pin `yarn@4.18.1` in their
`packageManager` field and run `yarn install` once when they are built. The
`publish` project puts `bin/yarn` first on `PATH`; it runs
`corepack yarn "$@"`, so Corepack picks the pinned version and the machine
needs no Yarn of its own and no `corepack enable`.

What that needs:

- **Corepack.** It ships with Node.js up to 24. On Node.js 25 and later,
  install it with `npm i -g corepack`.
- **Network once.** The first run downloads Yarn into Corepack's cache
  (`~/.cache/node/corepack` by default, or `COREPACK_HOME`). After that the
  suite runs offline. `src/yarn/global-setup.ts` does the download up front
  and fails with one clear error if it cannot. A CI job should cache that
  directory or allow the download.

What the Yarn profile writes, why it installs, and which variables `runCli`
strips are in [`tools/test-fixtures/README.md`](../tools/test-fixtures/README.md#adding-a-package-manager-profile).

## `plan/` vs `adapter-contract/`

The publish tests are split on purpose, and the split is what keeps adding a
package manager cheap.

`__tests__/publish/plan/` covers behaviour that doesn't depend on the package
manager — idempotent skips, dist-tag selection as a _concept_, topological
publish order, `private: true` exclusion, maintenance lines and the `latest`
guard. Covered once, in whatever manager is
convenient.

`__tests__/publish/adapter-contract/` is the definition of "this adapter works":
publishes a package the registry then serves, treats an unpublished package as
having no versions, recognises an already-published version, applies the
requested dist tag, reads where `latest` points (the `latest` guard depends on
it), surfaces a failing publish as a non-zero exit. It runs
`describe.each` over a `packageManagers` array that is **deliberately not**
derived from `packageManagerProfiles` — adding a manager means adding its name
to that array by hand, and every case must then pass with no other change to the
file. A derived array would let a new manager silently opt itself in.
