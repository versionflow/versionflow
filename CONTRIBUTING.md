# Contributing to VersionFlow

## Setup

You need Node.js 24 and pnpm. The pnpm version is pinned in the `packageManager` field of `package.json`; `corepack enable` installs it.

```bash
git clone https://github.com/versionflow/versionflow.git
cd versionflow
pnpm install
pnpm build
```

The CLI has no TypeScript runner. It always runs from `dist/`, and so do the end-to-end tests and the playground, so build after you change the source.

## Commands

The commands for building, linting, testing, running one test or one end-to-end project, and running the CLI are listed in [AGENTS.md](AGENTS.md#commands).

## Where things are

[ARCHITECTURE.md](ARCHITECTURE.md) describes the workspaces and the four kinds of code: domain, effects, workflows and commands. Read it before you add or move code. `pnpm lint` enforces its rules, and each violation message says how to fix it.

| Directory              | What it holds                                           | More                                                               |
| ---------------------- | ------------------------------------------------------- | ------------------------------------------------------------------ |
| `packages/cli`         | The `versionflow` CLI.                                  | [ARCHITECTURE.md](ARCHITECTURE.md)                                 |
| `packages/config`      | Reading and validating the config and flow-state files. | [`packages/config/README.md`](packages/config/README.md)           |
| `packages/action`      | The `release-pr` and `publish` GitHub Actions.          | [`packages/action/README.md`](packages/action/README.md)           |
| `e2e`                  | End-to-end tests that run the built CLI.                | [`e2e/README.md`](e2e/README.md)                                   |
| `tools/test-fixtures`  | Disposable monorepos and a local registry for tests.    | [`tools/test-fixtures/README.md`](tools/test-fixtures/README.md)   |
| `playground`           | The scripts behind `pnpm playground`.                   | [`playground/README.md`](playground/README.md)                     |
| `scripts/architecture` | The checks behind `pnpm lint`.                          | [`scripts/architecture/README.md`](scripts/architecture/README.md) |
| `website`              | The documentation site.                                 |                                                                    |

## Changing behaviour

- The exact output of every command is pinned by the characterization tests in `e2e/__tests__/characterization`. A snapshot change is a behaviour change. Make it on purpose and say so in the pull request.
- The version-bump rules are specified in [`website/concepts/version-bump-rules.md`](website/concepts/version-bump-rules.md). Change the page and the tests together.
- Update the page in `website/` that documents what you changed. Each command has a page in `website/commands/`.
- A change to the behaviour of `@versionflow/cli` or `@versionflow/config`, or to what users of the actions see in `@versionflow/action`, comes with a changeset in the same pull request. After `pnpm build`, run `pnpm cli changeset` from the repo root, then `pnpm cli validate`. A change that users of the packages and the actions do not see, such as a test, a refactor or a docs page, needs none.

## Releasing the action

`@versionflow/action` is released in the `action` flow, which has its own changesets in `.versionflow/action`. Merging the release pull request tags the release in this repository as `@versionflow/action@<version>`. After the `publish` job of that run, the `release-action` job of `.github/workflows/publish.yml` builds the tagged commit and copies the actions to the repository `versionflow/action` as one commit, tagged `v<version>`. It then moves the major tag `v<major>` to that commit. Users reference the actions in `versionflow/action`, which holds released versions only. Issues and pull requests for the action belong in this repository.

## Pull requests

A pull request does one thing. Its description follows the template in [`.github/pull_request_template.md`](.github/pull_request_template.md), which GitHub fills in when the pull request is opened; the comment in each section says what goes there. Every section stays except Visuals and Numbers, which are deleted when they do not apply.

## Before you open a pull request

Run what CI runs, in the order given in [AGENTS.md](AGENTS.md#before-you-finish).

CI also checks the prose in the READMEs and `website/` with [Vale](https://vale.sh), using the rules in `.vale.ini`.
