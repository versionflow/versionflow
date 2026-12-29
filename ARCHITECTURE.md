# Architecture

## What VersionFlow does

VersionFlow is a CLI (`versionflow`) that versions and publishes the packages of a monorepo. Contributors write changesets: markdown files with YAML front matter that name packages, a bump type and a changelog entry. The CLI reads the changesets, the config in `.versionflow/` and the current git branch, works out the release (new versions, dependent bumps, changelog entries, flow-state updates), and writes it to disk. Release flows are either stable (plain SemVer from one branch) or prerelease (named stages, each on its own branch, promoted to a stable branch). The commands are `init`, `changeset`, `status`, `validate`, `version`, `publish` and `publish-snapshot`.

## Workspaces

- `packages/cli` — the `versionflow` bin. All commands live here.
- `packages/config` — reads and validates `.versionflow/config.json` and the flow-state files.
- `packages/action` — two GitHub Actions. `release-pr` (`release-pr/action.yml`) keeps a pull request holding the next release of a branch: it runs the `versionflow` command, commits the result, pushes the release branch, writes the pull request and sets a commit status that says whether it is current. `publish` (`publish/action.yml`) publishes the merged release with the same command, pushes the created tags and reports whether the release commit and the merge commit hold the same files. Each action is built as a bundle with the files beside it. A third entry, `release` (`dist/release.mjs`), is this repository's own tool and not an action: it copies a released version of the two actions into the output repository as one commit, tags it `v<x.y.z>` and moves the major tag `v<major>`. Released versions live in the repository `versionflow/action`; this repository holds the source. Private, not published to npm.
- `tools/test-fixtures` — builds disposable git monorepos and spawns the built CLI against them; also starts a local registry.
- `tools/eslint-config`, `tools/typescript-config` — shared lint and compiler settings.
- `e2e` — the end-to-end suite, built on `tools/test-fixtures`.
- `playground` — a hand-driven sandbox monorepo, built on `tools/test-fixtures`.
- `website` — the documentation site.
- `plugins` — the Claude Code plugin with the setup and changeset skills.

```mermaid
graph TD
  cli["packages/cli (bin)"] --> config["packages/config"]
  fixtures["tools/test-fixtures"] -. spawns .-> cli
  e2e --> fixtures
  playground --> fixtures
  website -. dev .-> config
```

Shippable packages never import `tools/*`, `e2e`, `playground` or `website`, and `e2e` and `playground` do not import each other, whether by relative path or by package name. Other cross-workspace imports go through package names and their `exports` maps; that part is checked by review.

## Module kinds

Code in `packages/cli/src`, `packages/config/src` and `packages/action/src` is one of four kinds.

| Kind      | May do                                                                                                                                                    | May import                                                                                                                   |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Domain    | Compute: data in, data out. No I/O, no clock or randomness, no logging, no exit, no module-level state.                                                   | Other domain modules, `shared/`, `@versionflow/config` types and pure functions, pure third-party libraries (e.g. `semver`)  |
| Effects   | One kind of outside-world access, including interpreting the wrapped tool's output and flags (e.g. parsing a package manager's output). No release rules. | Node built-ins, third-party I/O libraries, `@versionflow/config`, `shared/`, other effect modules (through their `index.ts`) |
| Workflows | Sequence domain and effect calls where deciding and acting interleave, or where two commands share such a sequence.                                       | Domain, effects, `shared/`, other workflows (through their `index.ts`)                                                       |
| Commands  | Parse flags, prompt, call workflows, domain and effects, report, set the exit code.                                                                       | Workflows, domain, effects, `shared/`, `prompts/`                                                                            |

Every folder directly under `domain/`, `effects/` and `workflows/` is a module. Its `index.ts` is its whole public interface: code outside the module imports only that file. A file exports at most one value (function, const, class or enum), plus any number of types, and is named after that value in kebab-case. Inside a file the order is: imports, local constants, local types, the exports, then the local helper functions the exports call. A helper, type or constant used by one file stays in that file, unexported. A module-level constant that holds plain data is named in UPPER_SNAKE_CASE, in tests too; an object that carries behaviour (a zod schema, a formatter object, a class instance, a mock) is exempt. An `index.ts` only re-exports, and no other file does.

`packages/config` has no commands, so its two root-level files play that role: they are the only place in that package that combines domain and effects. `src/test-support/` is test-only data and helpers, not a module kind (see [Adding code](#adding-code)).

Three more rules:

- `shared/` holds only types and constants used by more than one module. It imports nothing in `src/` outside `shared/`. Anything used by one module lives inside that module.
- Commands do not import other commands. Logic two commands share goes to a domain module, or to a workflow if it must act.
- `prompts/` holds prompts shared by commands; it imports only other prompts, domain, effects and `shared/`, never a command or workflow.

Nothing else lives in `src/`. Every top-level entry of `src/` and every module folder has a row in [Modules](#modules), and every row has a folder; `pnpm lint` checks both.

## Modules

`packages/cli/src`:

| Module                                  | Role                                                                                                                                                           |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`                              | Commander wiring and the top-level error boundary.                                                                                                             |
| `commands/<name>`                       | One per CLI command: flags, prompts, sequencing, reporting, exit code.                                                                                         |
| `commands/__tests__`                    | Tests that cover every command (the help examples). Not a command.                                                                                             |
| `prompts/`                              | Prompts shared by two or more commands. Imported by commands only; imports no command.                                                                         |
| `workflows/apply-release-plan`          | Writes a release plan to disk with rollback.                                                                                                                   |
| `workflows/prepare-publish-plan`        | Asks the registry what each package already has, then plans what to publish, where and under which tag.                                                        |
| `workflows/publish-run`                 | Publishes packages, creates tags, builds the report; shared by `publish` and `publish-snapshot`.                                                               |
| `workflows/snapshot-package-jsons`      | Temporarily rewrites `package.json` files for a snapshot and restores them.                                                                                    |
| `workflows/current-branch-release-plan` | Loads inputs for the current branch and plans; shared by `status` and `version`.                                                                               |
| `workflows/read-changesets`             | Lists a flow's changeset files, then reads, parses and validates each one; shared by `validate` and `current-branch-release-plan`.                             |
| `workflows/detect-changed-packages`     | Ranks the release branches with git, diffs against the nearest and maps the changed files to packages; any failure is "no suggestion".                         |
| `domain/versions`                       | Version-bump rules.                                                                                                                                            |
| `domain/release-plan`                   | Builds a release plan from config, flow states, packages and the changesets to release; checks `sameVersionPackages` batches.                                  |
| `domain/changesets`                     | Parses, validates and serialises changeset content.                                                                                                            |
| `domain/flows`                          | Flow and branch rules (which flow and stage a branch belongs to).                                                                                              |
| `domain/publish-plan`                   | Publish rules: package scope, registry URL form, dependency order, the `latest` regression check.                                                              |
| `domain/git-tags`                       | Which package versions a publish run tags, their tag names, and what happens to each tag.                                                                      |
| `domain/snapshot`                       | Which packages can be snapshotted, the snapshot plan and version, and the snapshot `package.json` rewrite.                                                     |
| `domain/changed-packages`               | Maps changed files to packages; lists the candidate comparison bases in tie-break order.                                                                       |
| `domain/ordering`                       | Code-point comparison of strings, so file names and paths sort the same on every machine.                                                                      |
| `domain/reports`                        | Builds the JSON reports for `status`, `version`, `changeset` and `publish`; their file paths are relative to the workspace root.                               |
| `domain/formatting`                     | Turns values into styled strings; paths are shown relative to a workspace root passed in. The only importer of `chalk` (`tokens.ts`).                          |
| `effects/fs`                            | File and directory reads, writes, listing, creation and removal.                                                                                               |
| `effects/git`                           | Git queries and tag creation.                                                                                                                                  |
| `effects/package-manager`               | Package-manager detection, subprocess runs, registry access.                                                                                                   |
| `effects/workspace`                     | Reads workspace packages from disk.                                                                                                                            |
| `effects/config`                        | Loads config and flow states through `@versionflow/config`.                                                                                                    |
| `effects/terminal`                      | Logger (writes through `effects/process`) and prompt cancellation handling.                                                                                    |
| `effects/process`                       | Exit and exit code, working directory, environment, TTY and CI checks, signal listeners, standard-stream writes, screen clear, the CLI's own package identity. |
| `shared/types`, `shared/constants`      | Only what crosses module boundaries.                                                                                                                           |
| `test-support/`                         | Test data and helpers shared by the tests of more than one module; imported only from `__tests__/`.                                                            |

Version-bump rules are specified in `website/concepts/version-bump-rules.md`; read it before changing `domain/versions`.

`packages/config/src`:

| Module                              | Role                                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------ |
| `domain/schemas`                    | Zod schemas and types for the config and flow-state files.                                 |
| `domain/validation`                 | Parses and validates file contents and returns problems as values.                         |
| `domain/json-schema`                | Builds the JSON Schema published for `config.json` and the URL it is published at.         |
| `domain/paths`                      | The `.versionflow/` layout, relative to a given workspace root.                            |
| `effects/fs`                        | File reads for the package.                                                                |
| `effects/process`                   | Reads the package's own name and version.                                                  |
| `resolve-config-and-flow-states.ts` | Root-level: reads the files through `effects/fs`, parses them, returns config or problems. |
| `get-config-schema-url.ts`          | Root-level: the schema URL for this package's version.                                     |
| `index.ts`                          | The public API, listed below. No file inside the package imports it.                       |
| `__tests__/`                        | Tests of the root-level files.                                                             |
| `test-support/`                     | Test data shared by the tests of more than one module; imported only from `__tests__/`.    |

The public API of `@versionflow/config`: `resolveConfigAndFlowStates(workspaceRoot)`, `validateConfig`, `getSnapshotTagProblem`, `buildConfigJsonSchema`, `getConfigSchemaUrl`, the config, flow-state and problem types, and the path helpers `getConfigAbsolutePath` and `getFlowStateAbsolutePath`, which take the workspace root as an argument. It exports no generic filesystem helpers.

`packages/action/src`:

| Module                     | Role                                                                                                                                                                   |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `release-pr.ts`            | Entry file of the `release-pr` action; only calls its command.                                                                                                         |
| `publish.ts`               | Entry file of the `publish` action; only calls its command.                                                                                                            |
| `release.ts`               | Entry file of `release`, which fills the output repository; only calls its command.                                                                                    |
| `commands/<name>`          | One per entry file: inputs, clients, printed messages, outputs, job summary, exit code.                                                                                |
| `workflows/release-pr`     | Builds the release commit, then creates, updates or closes the release pull request and sets its status.                                                               |
| `workflows/publish`        | Checks that the checked-out commit may be published, publishes it, pushes the created tags and compares the release commit with the merge commit.                      |
| `workflows/output-release` | Releases a version of the action to the output repository: one commit with the bundle and the definitions, its exact tag, and the major tag.                           |
| `domain/inputs`            | Parses the raw inputs of each action into values with defaults, or lists every problem in them.                                                                        |
| `domain/output-release`    | Decides whether a version of the action is released to the output repository, where its major tag belongs, and which files the output holds.                           |
| `domain/pr-body`           | Renders the release pull request description and rewrites its marked parts, keeping the text around them.                                                              |
| `domain/publish-target`    | Decides from the event whether the checked-out commit is the one to publish.                                                                                           |
| `domain/release-commit`    | Writes the release commit message and decides whether a release branch is one release commit on the base branch.                                                       |
| `domain/release-pr-status` | Builds the commit status that says whether a release pull request is current.                                                                                          |
| `domain/reports`           | Summarizes what a publish run released.                                                                                                                                |
| `domain/staleness`         | Lists what changed on the base branch since the cut that makes a release out of date.                                                                                  |
| `effects/cli`              | Runs the `versionflow` command, writes its output to the job log, and reads the reports it prints or writes.                                                           |
| `effects/fs`               | Appends to the runner's output and job summary files; reads JSON files; deletes and copies files; makes temporary directories.                                         |
| `effects/git`              | Git queries, the release commit, and pushes of branches and tags to `origin`; starts a repository for a remote, commits a whole work tree, lists and sets remote tags. |
| `effects/github`           | Pull requests, commit messages and commit statuses of one repository through the GitHub API.                                                                           |
| `effects/process`          | Reads the action inputs, the runner's `GITHUB_*` and `RUNNER_TEMP` variables, the environment and the event payload; sets the exit code; writes to stdout.             |
| `shared/`                  | Types used by more than one module.                                                                                                                                    |
| `test-support/`            | Helpers for tests; imported only from `__tests__/`.                                                                                                                    |

### Module notes

- `domain/release-plan` — bump intents start from what the changesets ask for and grow in rounds until a round changes nothing. A round first gives every member of a `sameVersionPackages` batch the highest bump type any member holds, then adds a patch intent for each dependent whose range a new version leaves. The order inside a round matters: a package bumped as a batch member may push a dependent out of its range. The two steps also feed each other, because that dependent may be a member of another batch, so neither runs only once. A dependency cascade settles in one round; each batch chained to another adds a round. New versions are then computed per package from its current version, bump type and prerelease tag. Batch members share all three, so they land on the same version with no special handling.
- `domain/changed-packages` — the comparison bases are the release branches the config names and nothing else. Any other branch sitting at an ancestor of HEAD would be the nearest base and hide the commits before it.
- `domain/formatting` — a message that names a CLI command is built here, not in `@versionflow/config`, which knows no commands. That is why `effects/config` checks that the config file exists before it asks the config package: the missing-config message points at `versionflow init`. Each kind of value has one formatter, listed under [Styled values](#styled-values).
- `domain/json-schema` (in `packages/config`) — the JSON Schema is generated from the zod schema, so the two cannot drift apart. It serves editor completion and inline errors only; validation runs on the zod schema. `init` writes a `$schema` reference to the schema published with the installed version, so an editor checks against what the CLI validates.
- `effects/git` — every call makes its own git client: simple-git queues the tasks of one client, so calls that run in parallel need one each. A call that produces no output for five seconds is killed, because a hung command is worse than losing the changed-package suggestions. A call whose failure stops the command anyway turns the timeout off and waits.
- `effects/cli` (in `packages/action`) — the command runs without the action's token input: a publish runs package lifecycle scripts, which must not receive the token. Those scripts can also print workflow commands such as `::add-mask::` or `::error::`, so the output reaches the log only inside a log group and a `::stop-commands::` block whose token is a fresh random UUID; the closing lines are written whatever the run's outcome. `publish` output is written as it arrives, so a job that is stopped still shows it. `version` output is written only when the run returned no report, because a successful run prints the report the action reads. The workflows return the output of a failed run for the job summary, and the commands do not print it again.
- `effects/git` (in `packages/action`) — the token reaches git as an `http.<server>/.extraheader` value read from an environment variable (`--config-env`), so it is neither in the arguments nor written to a config file that would have to be cleaned up. An empty value goes first, because git sends every header configured for a URL and a server rejects two authorizations, such as one a checkout step stored. Every git call runs with `core.hooksPath=/dev/null`, so no hook runs (a hook could change what is released), and with an environment that leaves out `INPUT_TOKEN`; simple-git checks the arguments as usual, with `core.hooksPath` the one key allowed through its `allowConfig` option.
- `effects/package-manager` — each package manager has its own adapter, so their flags, argument order and command structure can differ without branches in shared code. Yarn classic (1.x) uses the npm adapter: it has no `workspace:` protocol to rewrite and reads the same `.npmrc`, so `npm publish` does what `yarn publish` would, without classic's interactive version prompt. pnpm's own git checks are turned off: `publish` checks the branch against the flows itself, and a snapshot may go out from any branch. The configured registry is resolved once per scope: package managers give every package in a scope the same registry, and only `publishConfig.registry` in a package's own `package.json` sets another. A command that is stopped stops the whole process tree below it, because a shim in front of the package manager (Volta-style, or a Windows `.cmd`) does not pass a signal on; the signal is SIGTERM whatever stopped the run, because Yarn ignores SIGINT while a script runs.
- `effects/process` — `canPrompt` is the one place that decides whether a question can be asked. `CI` rules prompts out even with a terminal, because some runners allocate a pseudo-terminal nobody is watching.

### Styled values

Every value a message shows goes through the formatter that owns its kind, so the same kind always looks the same. The formatters live in `domain/formatting`, one per file; `tokens.ts` holds the colours they use and nothing outside the module reads it.

| Kind of value                                                    | Formatter                  | Style                                |
| ---------------------------------------------------------------- | -------------------------- | ------------------------------------ |
| Package name                                                     | `pkgName`                  | bold                                 |
| Flow name                                                        | `flowName`                 | bold                                 |
| Version that exists: current, already published, on the registry | `pkgVersion`               | plain                                |
| Version a run creates or publishes                               | `newVersion`               | green                                |
| Version change, old to new                                       | `versionBump`              | `pkgVersion` → `newVersion`          |
| Branch or other git ref                                          | `branchName`               | cyan                                 |
| Git tag                                                          | `gitTagName`               | cyan                                 |
| Commit SHA                                                       | `commitSha`                | dim, first seven characters          |
| Command the user can type                                        | `commandName`              | cyan                                 |
| File path                                                        | `filePath`                 | cyan, relative to the workspace root |
| Changeset file                                                   | `changesetName`            | cyan, file name only                 |
| Path inside a JSON file                                          | `jsonPath`                 | cyan                                 |
| Registry URL                                                     | `registryUrl`              | cyan, credentials removed            |
| Dist-tag                                                         | `distTag`                  | magenta                              |
| Aside or secondary note                                          | `hint`                     | dim                                  |
| The `error` label, a count of errors                             | `errorLabel`, `errorCount` | bold red                             |

A version about to be published is a new version wherever it appears: in the publish plan, in the first-publish warning and in the `latest` guard. Flags are written as typed, from each command's `*_OPTION` constant, with no styling. Quotes around a value belong to the message, not to the formatter. The product is spelled "VersionFlow" in messages; `versionflow` in lower case is the command.

A message with a styled value is built where the formatters can be called: in `domain/formatting`, in another domain module that returns a problem, or in a command. Effects and workflows hand the values over as data instead: a returned outcome (`completePublishRun` returns the report path it could not write; `preparePublishPlan` returns the package where a cycle closes, or the `latest` regressions) or a typed error with fields (`ReleaseRollbackError`, `SnapshotRestoreError`, `RegistryQueryError`). The command turns that into the message. The error text of a package that failed to publish is the exception: it is also the `error` field of the publish report, so it stays the plain text the package-manager adapter wrote.

## Side effects

Each side-effect API may be imported only by the modules that own it.

| API                                                                                       | Owned by                                                          |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `fs`, `node:fs`, `fs/promises`, `node:fs/promises`                                        | `effects/fs`, `effects/workspace`, `effects/package-manager`      |
| `child_process`, `node:child_process`                                                     | `effects/package-manager`; in `packages/action`, `effects/cli`    |
| the `fetch` global                                                                        | `effects/package-manager`; in `packages/action`, `effects/github` |
| `simple-git`                                                                              | `effects/git`                                                     |
| `@manypkg/get-packages`, `package-manager-detector`                                       | `effects/workspace`, `effects/package-manager`                    |
| `@inquirer/*`, `inquirer-grouped-checkbox`                                                | `effects/terminal`, `prompts/`, `commands/*/prompts/`             |
| `chalk`, `chalk/*`                                                                        | `domain/formatting` (one file)                                    |
| the `process` global, `process`, `node:process`, `module`, `node:module`, `os`, `node:os` | `effects/process`                                                 |
| `console`                                                                                 | nowhere; use the logger in `effects/terminal`                     |
| `globalThis`, `global`                                                                    | nowhere; import the API from the module that owns it              |
| dynamic `import()`                                                                        | nowhere; use a static import                                      |
| any other Node built-in, with or without `node:`                                          | `effects/*`; elsewhere only `path` and `util` (see below)         |
| `resolveConfigAndFlowStates` from `@versionflow/config`                                   | `effects/config`                                                  |

Outside `effects/`, the only Node built-ins are `path` and `util`, and domain code may not use `util`. Domain code also may not read the clock or randomness, start timers, or import packages that do I/O or read process state. The lint message names the API and where it belongs; the full lists are in [`scripts/architecture/README.md`](scripts/architecture/README.md#banned-outside-their-owners).

There are two roots, and neither is called "repo root":

- **Workspace root** — the working directory. It locates `.versionflow/`, workspace packages and the package manager, and is the base for relative paths in output.
- **Git root** — `git rev-parse --show-toplevel`. Used only to map changed files to packages.

No module-level state: no caches, no mutable singletons set by one call and read by another, and no top-level `let` or `var`. A command loads config and packages once and passes them down as arguments. The workspace root is the working directory, which does not change during a run, so code below the command may read it again through `getWorkspaceRoot()`. State that lives for one call, such as the registry-URL memo inside `createRegistryUrlResolver`, is not module-level state. The one exception is the colour switch in `domain/formatting/tokens.ts`: chalk detects colour when it loads, and `index.ts` turns it off once, before anything is styled, when `NO_COLOR` is set. Nothing else writes it.

## Errors

- **Domain modules** return problems as values. They do not throw for user-facing errors; a `throw` in domain code means a bug (a broken invariant).
- **Effect modules** throw only for unexpected failures (a git command failing, a write failing). Expected outcomes (a missing file, not a git repository) are returned as values.
- **Commands** are the only place that logs problems and sets the exit code. `process.exit` is called from one helper in `effects/process`. A command stops on a fatal problem by logging through `logger.error` what `domain/formatting` formats: one line for a single problem (`formatFatalError` or `formatFatalMessage`), the numbered list of every problem with the options it was run with (`formatOptionProblems`), one line per group for a config it could not load (`formatConfigLoadFailure`), or one line per problem group (`formatProblemGroup`). Then it calls `exitProcess(1)`. `effects/process` also owns `process.exitCode` (`setExitCode`), for commands that must not cut off piped output.

`index.ts` has one top-level error boundary. Anything thrown and not handled below it is printed as a formatted message through the logger, and the process exits with code 1. The message reads `Unexpected error: <message>`, and no stack trace is printed. Ctrl-C at a prompt exits with code 130: the prompt rejects, commands let the rejection propagate, and the boundary prints one line instead of a stack trace.

## Workflows

Workflows are the exception to "decide in domain, act in effects". They take their effect dependencies as explicit parameters where that lets tests run without module mocks. They do not log, write to the terminal or exit: they may not import `logger`, `exitProcess`, `setExitCode` or the stream writers. Expected problems go back to the command as returned outcomes; a failure may propagate to the command as a rejection, once the workflow has cleaned up what it started (`apply-release-plan` rejects after rolling back its writes, with a `ReleaseRollbackError` naming the files it could not roll back; `prepare-publish-plan` returns a dependency cycle or a `latest` regression as a problem and rejects only on unexpected failures, such as a failed registry query). The one workflow-to-workflow edge is `current-branch-release-plan` → `read-changesets`. Adding a workflow means adding its row to [Modules](#modules) and a line below saying why it cannot decide, then act; `pnpm lint` fails until both exist.

- `apply-release-plan` — what a failure rolls back depends on which writes already ran and what each file held before, so each file's original is recorded before it is written and the writes run one after another.
- `prepare-publish-plan` — a package's registry URL is resolved only when the registry's answer keeps it in the plan, so registry queries and decisions alternate per package.
- `publish-run` — whether the next package is published, which tags are created and what goes in the report depend on how the publishes before them went; `publish` and `publish-snapshot` share the sequence. The first failed publish stops the run, since the packages after it may depend on the version that did not go out, and what was published stays, since a registry push cannot be undone.
- `snapshot-package-jsons` — the rewritten `package.json` files must be restored after the publish whatever its outcome, so the rewrite and the restore wrap the act. The one exception is a publish process that could not be stopped: the files then stay rewritten, because a publish still running would read a restored `package.json` and publish the real version.
- `current-branch-release-plan` — reads the branch, then loads the inputs that branch selects, then plans; `status` and `version` share the sequence, so a `status` that passes means the checks of `version` pass too.
- `read-changesets` — the workspace packages are asked for only once a changeset's front matter passes the schema, and a file that fails to read (or whose packages cannot be had) becomes that file's problem while the next file is still read; `validate` and `current-branch-release-plan` share the sequence.
- `detect-changed-packages` — which refs are diffed depends on earlier git answers (remotes, existing refs, distances), and every failure must end as "no suggestion" rather than stop the command; `changeset` and `publish-snapshot` share the sequence.
- `release-pr` — in `packages/action`; the base branch and the release branch can move while the CLI builds the release, so both are read again after the build, and whether to push, and then whether to write the pull request, depends on those answers.
- `publish` — in `packages/action`; whether the CLI runs depends on the pull request and the history read before it, and which tags are pushed depends on its report, also after a failed publish. The comparison comes last and cannot fail the run, because the packages are already published.
- `output-release` — in `packages/action`; whether anything is pushed depends on the tags the output repository already has, and the major tag is set from the tags as they are after the push.

## Tests

Unit tests are vitest files in a `__tests__/` folder next to the code they cover.

- **One subject.** `<name>.test.ts` tests `<name>.ts` in the folder above it, and nothing else. It imports its subject from the subject's own file (`../<name>.js`), never through its own module's `index.ts`, which it does not mock either; other modules are still imported through their `index.ts`. It does not import another file of that folder, unless to mock it: expected values and inputs are written out as literal data, not computed by the code under test or its neighbours.
- **Only effects are mocked.** A test may mock an effect module, a workflow, a prompt, a third-party I/O library, or a neighbouring file that reaches one of those. Pure code (every domain module, and any file that imports only pure code) runs for real: the test gives it input that produces the outcome it needs.
- **Behaviour, not internals.** A test covers its subject's input, output and side effects (what it logs, writes, runs or requests). Each test guards a behaviour or an assumption that matters; constants and trivial cosmetic functions get no tests of their own.
- **Helpers are a warning sign.** A function defined in a test file that repeats part of the logic under test will drift from it. Where test data lives is under [Adding code](#adding-code).

`commands/__tests__/help-examples.test.ts` is the one test that covers a whole folder: it runs every command's help examples. End-to-end behaviour, including exact CLI output, is covered by `e2e/`.

## Data flow of `version`

```mermaid
sequenceDiagram
  participant cmd as command (version)
  participant proc as effects/process
  participant cfg as effects/config
  participant cur as workflows/current-branch-release-plan
  participant git as effects/git
  participant ws as effects/workspace
  participant rc as workflows/read-changesets
  participant plan as domain/release-plan
  participant apply as workflows/apply-release-plan
  participant fs as effects/fs
  cmd->>proc: read workspace root
  proc-->>cmd: workspace root
  cmd->>cfg: load config and flow states
  cfg-->>cmd: config, flow states, or problems
  cmd->>cur: plan for the current branch(config, flow states, flows)
  Note over cur: check the flows
  cur->>git: read current branch
  git-->>cur: branch name
  Note over cur: check the branch
  cur->>ws: read workspace packages
  ws-->>cur: packages
  Note over cur: check included packages exist
  Note over cur: check same-version batches
  cur->>rc: read each flow's changesets
  rc->>fs: list and read changeset files
  rc-->>cur: changesets, or problems
  cur->>plan: prepareReleasePlan(config, flow states, packages, changesets plan)
  plan-->>cur: release plan
  cur-->>cmd: release plan, or problems
  alt problems
    Note over cmd: log problems
    cmd->>proc: exit 1
  else plan
    cmd->>apply: executeReleasePlan(packages, plan)
    apply->>fs: write package.json files, flow states, changelogs
    apply->>fs: remove released changesets
    apply-->>cmd: written files, or a rejection after rolling back
    Note over cmd: report; exit 1 on a rejection
  end
```

The planning step touches nothing on disk. Everything it needs, the changesets plan included, arrives as arguments from the workflow, so its tests pass plain data and need no mocks.

## Enforcement

`pnpm lint` checks:

- the import rules between kinds, modules and workspaces, and that modules are imported only through `index.ts`;
- side-effect ownership: each API in [Side effects](#side-effects) only in its owners;
- the folder layout, and that the tables in [Modules](#modules) and the list in [Workflows](#workflows) match the folders;
- that a file exports at most one value plus any types and is named after that value, only `index.ts` re-exports, and an `index.ts` does nothing else;
- the order inside a file: imports, local constants, local types, exports, local helper functions;
- that workflows do not import the logger, exit or stream-write helpers;
- that no source file has a top-level `let` or `var`;
- that types are imported with their own `import type` statement, never as a `type` specifier inside a value import;
- that every file in `shared/` is used by at least two modules;
- that a module-level constant holding a string, number, boolean or array is named in UPPER_SNAKE_CASE;
- that no TypeScript suppression comment (`@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`) is used;
- that a test file is named after the one source file it tests, imports no other file of that folder unless it mocks it, and mocks only code that does effects;
- unused files, exports and dependencies, and exports that only tests use.

Every violation message says how to fix it. Fix the code; rules are not silenced, and inline ESLint comments are inert in every workspace and rejected. The enforcement files are review surface. Each rule, what it rejects and how to change one is in [`scripts/architecture/README.md`](scripts/architecture/README.md).

### Checked by review, not by tools

- Mutation of a module-level `const` collection (a `Map`, `Set`, array or object), such as a cache.
- UPPER_SNAKE_CASE for module-level constants that hold plain data in an object, a `Set`, a `Map` or a regular expression; an object that carries behaviour (a zod schema, the `tokens` and `glyph` formatters, a class instance such as `colors` or `logger`, a `vi.hoisted` `mocks` object, a mock function) keeps its camelCase name.
- Config and packages are loaded once, by the command, and passed down; prompts receive the data they show as arguments.
- The [Errors](#errors) rules.
- Workflows take their effect dependencies as parameters where that spares tests module mocks.
- The [Tests](#tests) rules about what a test covers and about helpers in test files; mocks of a package (rather than a file) are not checked.
- Every styled value in output goes through its formatter in `domain/formatting`, and the same kind of value is never styled two ways.
- Comments: a comment on a function states its contract (what it takes, returns and guarantees), not why it exists; the reasons live in this guide or the website, linked where needed. A comment on a smaller unit does not describe the unit around it.
- Domain purity beyond the bans: ambient state read through an allowed import or an argument, mutated inputs, the clock or randomness reached another way (another global, an aliased `Date`), and what a function passed to domain code does.
- Timing: moving a read, await, write or network call to another step can change behaviour even when the value is the same; tests catch it only where a scenario pins it.
- The root-level files and root `__tests__/` of `packages/config` do not import its `index.ts`.
- A new package under `packages/` is not checked until the enforcement files name it.
- Changes to the enforcement files: any of them can weaken a rule.

## Adding code

**A domain module**

1. Create `domain/<name>/` with one file per export and an `index.ts` that re-exports the public ones.
2. Take everything as arguments; return results or problems as values.
3. Import only other domain modules' `index.ts`, `shared/` and pure libraries.
4. Put tests in `domain/<name>/__tests__/`; they pass plain data and need no mocks.

**An effect module**

1. Create `effects/<name>/` with an `index.ts`. It wraps one kind of outside-world access.
2. If it needs a side-effect API, add the module as an owner in the ESLint architecture config and in the [Side effects](#side-effects) table.
3. Return expected outcomes as values; throw only for unexpected failures.
4. Make no decisions that belong to the domain, and keep no module-level state.

**A command**

1. Create `commands/<name>/` and register it in `index.ts`.
2. Read inputs through effect modules, pass them to domain modules, act through effects or a listed workflow.
3. Report problems through the logger and set the exit code (see [Errors](#errors)).
4. Flags answer the matching prompts; prompt only for what the flags left open, and only when prompting is allowed. Check every flag before the first prompt and report all flag problems together, so nobody answers questions only to learn that a flag was wrong.

**Test data**

Test data used by the tests of one module stays in its `__tests__/`, one value per file, named after it. Data shared by tests of more than one module goes in `src/test-support/`, which is kept out of the build and imports only domain, `shared/` and other `test-support/` files. Like `__tests__/`, it may use side-effect APIs and Node built-ins directly (for example, the helper that creates a disposable git repository).

**A prompt**

1. Put it in `commands/<name>/prompts/`, or in `prompts/` if two or more commands use it.
2. Pass it the data it shows as arguments; it does not load config or packages.
3. Import `@inquirer/*` only here or in `effects/terminal`.
