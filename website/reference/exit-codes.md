---
title: Exit codes
description: The exit codes every VersionFlow command uses, what counts as success, and how Ctrl-C differs from declining a prompt.
---

# Exit codes

Every command uses the same three exit codes. `publish-snapshot` has a fourth, 143, for [a signal during the publish](#signals-during-a-snapshot-publish).

| Code | Meaning                                                                                                                                                                                                                       |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Success. This includes runs with nothing to do, such as `version` with no changesets or `publish` when every version is already on the registry, and answering "no" at a confirmation prompt.                                 |
| 1    | Any failure. Operational errors: an invalid config or changeset, a git, registry or package manager error, a failed package, a write error after rollback. Usage errors: an unknown flag, a missing or invalid flag argument. |
| 130  | You pressed Ctrl-C at an interactive prompt. The command prints `Cancelled.` and stops. 130 is 128 + `SIGINT`, the code POSIX shells report for an interrupted program.                                                       |

Each command page has an exit-status section that lists its own cases.

## Nothing to do is success

A run that finds nothing to do exits 0, so a CI step does not fail on a quiet day:

| Command            | Nothing to do                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------- |
| `status`           | No pending changesets. The preview says so.                                                 |
| `version`          | No changeset that requires a version bump. Nothing is written.                              |
| `publish`          | Every version is already on the registry, or the selected flows have only private packages. |
| `publish-snapshot` | Every package in the release flows is private, so there is nothing to offer at the prompt.  |
| `validate`         | No changesets. The config and flow state are still checked.                                 |

To tell "nothing to do" apart from "did something", read the output rather than the exit code. For example, `status --json` and `version --json` report `hasReleases`, and `publish --report-file` reports each package's outcome.

## Declining is not cancelling

Answering "no" at a confirmation prompt is a decision, so it exits 0. Examples are the "Publish the packages listed above?" prompt of `publish` and `publish-snapshot`, and the final confirmation of `changeset`. Nothing is published or written.

Pressing Ctrl-C at any prompt interrupts the command, so it exits 130. This holds for every prompt of every command, including the middle of the `init` questions. Nothing is written, and `--report-file` writes no report.

## Without a terminal

A command never prompts when stdin or stdout is not a terminal, when you pass `--no-interactive`, or when the `CI` environment variable is set to anything other than an empty string, `0` or `false`. Some CI runners and agent harnesses attach a terminal that nobody watches; `--no-interactive` stops the command from waiting on it. The flag goes before or after the command name: `versionflow --no-interactive publish` and `versionflow publish --no-interactive` both work.

A flag that would have answered a missing question becomes required, and leaving it out exits 1. For example, `publish` without `--yes` exits 1 before it reads git or the registry.

Because no prompt appears, such a run exits 0 or 1, never 130.

## Signals during a snapshot publish

While `publish-snapshot` publishes, the `package.json` files hold snapshot versions. If the process receives `SIGINT` (Ctrl-C) or `SIGTERM` at that point, it restores the files first and then exits with 130 or 143 (128 + `SIGTERM`).
