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
- A change to the behaviour of `@versionflow/cli` or `@versionflow/config` comes with a changeset in the same pull request. After `pnpm build`, run `pnpm cli changeset` from the repo root, then `pnpm cli validate`. A change that users of the packages do not see, such as a test, a refactor or a docs page, needs none.

## Pull requests

A pull request does one thing. Its description follows the template in `.github/pull_request_template.md`, which GitHub fills in when the pull request is opened:

- **Problem** and **Why this change** come first: what is wrong, for whom, and why this change addresses the cause rather than a symptom.
- **Approach** explains how the change works. A diagram or an image goes in when it helps; `gh pr create --attach <file>` uploads an image.
- **Behaviour** states what users see before and after, every changed snapshot, and the changeset. "No runtime change" is a valid answer.
- **Numbers** is required when performance or another quantity is the point of the change or moves noticeably: the metric, the command, and the result before and after on the same machine.
- **Checked** lists what was run and what was not.

Every section stays except Numbers, which is deleted when it does not apply.

## Before you open a pull request

Run what CI runs, in the order given in [AGENTS.md](AGENTS.md#before-you-finish).

CI also checks the prose in the READMEs and `website/` with [Vale](https://vale.sh), using the rules in `.vale.ini`.
