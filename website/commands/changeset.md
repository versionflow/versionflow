---
title: changeset
description: Create a changeset that describes a change and the packages it affects.
---

# changeset

## What it does

`changeset` writes a changeset file for a change. A changeset names the packages, the bump type, the changelog label and a short message. The command writes one file for each release flow that includes at least one of the chosen packages. Each file lists only that flow's packages.

Any flag you leave out is asked interactively, or reported as missing when prompts are off (no terminal, `CI`, or `--no-interactive`). In a terminal, the packages you changed on the current branch appear in their own group at the top of the package list.

## Usage

```bash
versionflow changeset [options]
```

## Options

| Flag                       | Argument     | Default | Description                                                                            |
| -------------------------- | ------------ | ------- | -------------------------------------------------------------------------------------- |
| `--packages <packages>`    | `<packages>` | asked   | Comma separated list of packages to include. May be repeated.                          |
| `--message <message>`      | `<message>`  | asked   | Short description of the change.                                                       |
| `--preset <preset>`        | `<preset>`   | asked   | Change preset from config.json that supplies the bump type and changelog label.        |
| `--bump <bumpType>`        | `<bumpType>` | asked   | Version bump type: patch, minor or major.                                              |
| `--label <label>`          | `<label>`    | asked   | Changelog category label.                                                              |
| `--exclude-from-changelog` |              | off     | Exclude the change from the changelog: no version bump, nothing added to CHANGELOG.md. |
| `--json`                   |              | off     | Print the written changesets as JSON to stdout.                                        |
| `--no-interactive`         |              | off     | Never prompt, even in a terminal. On when `CI` is set.                                 |
| `-h, --help`               |              |         | Display help for the command.                                                          |
| `-v, --version`            |              |         | Print the CLI version.                                                                 |

Flag rules:

- `--preset` cannot be combined with `--bump`, `--label` or `--exclude-from-changelog`.
- `--exclude-from-changelog` cannot be combined with `--bump` or `--label`.
- `--bump` and `--label` go together. Give both, or answer the missing one interactively.
- Every package must exist in the workspace and belong to a release flow.

The command checks every flag before it asks anything, and reports all problems in one error.

## When prompts are off

[Without a terminal](/reference/exit-codes#without-a-terminal) says when prompts are off.

When it cannot prompt, give the command everything it needs:

- `--packages`
- `--message`
- one of `--preset`, `--bump` with `--label`, or `--exclude-from-changelog`

Missing items are all listed in a single error, and nothing is written.

`--json` does not change when the command asks questions. It asks only when stdout is a terminal, so whenever stdout is captured (piped, redirected or read by another program) the command takes the non-interactive path and stdout carries only the JSON.

## Exit status

| Code | Meaning                                                                                          |
| ---- | ------------------------------------------------------------------------------------------------ |
| 0    | The changeset was written, or you answered "no" to a confirmation (nothing written).             |
| 1    | Any failure: invalid or unknown flags, missing flags when prompts are off, or an invalid config. |
| 130  | You pressed Ctrl-C at a prompt (nothing written).                                                |

See [Exit codes](/reference/exit-codes) for the scheme every command follows.

## JSON output

`--json` prints one document to stdout after the files are written, instead of the "Changeset written at" lines. Errors still go to stderr, and nothing is printed to stdout when the command fails. Additions to the document are non-breaking. Renames and removals are breaking.

When nothing is written, no document is printed. That happens when the command fails (exit 1), when you answer "no" at a confirmation (exit 0), or when you press Ctrl-C at a prompt (exit 130, `Cancelled.` on stderr). The last two need a prompt, so they cannot happen when stdout is captured.

[`status --json`](/commands/status#json-output) describes a pending changeset with the same fields, without `flow`.

| Field                                 | Type    | Description                                                                                         |
| ------------------------------------- | ------- | --------------------------------------------------------------------------------------------------- |
| `changesets[]`                        | array   | One entry per file written, in config flow order. A changeset that spans two flows has two entries. |
| `changesets[].flow`                   | string  | The flow whose directory the file was written to.                                                   |
| `changesets[].file`                   | string  | Path relative to the repository root, with `/` separators.                                          |
| `changesets[].packages`               | array   | The packages in this file. Only this flow's packages.                                               |
| `changesets[].bumpType`               | string  | `patch`, `minor` or `major`. Omitted for an excluded changeset.                                     |
| `changesets[].changelogCategoryLabel` | string  | The changelog category. Omitted for an excluded changeset.                                          |
| `changesets[].excludeFromChangelog`   | boolean | Whether the change is excluded from the changelog.                                                  |
| `changesets[].message`                | string  | The message, trimmed.                                                                               |

```bash
versionflow changeset --packages @vf/widget --message "Add a retry option" --preset feature --json
```

```json
{
  "changesets": [
    {
      "flow": "main",
      "file": ".versionflow/main/polite-mussel-write-1198.md",
      "packages": ["@vf/widget"],
      "bumpType": "minor",
      "changelogCategoryLabel": "Features",
      "excludeFromChangelog": false,
      "message": "Add a retry option"
    }
  ]
}
```

## Examples

Create a changeset from a preset. The preset `feature` comes from `changePresets` in the config.

```bash
versionflow changeset --packages @vf/widget --message "Add a retry option" --preset feature
```

```text
Changeset written at .versionflow/main/polite-mussel-write-1198.md
```

Set the bump type and label yourself:

```bash
versionflow changeset --packages @vf/widget --message "Fix timeout" --bump patch --label Fixes
```

```text
Changeset written at .versionflow/main/thirsty-squirrel-loiter-8861.md
```

Record a change that needs no release:

```bash
versionflow changeset --packages @vf/widget --message "Tidy" --exclude-from-changelog
```

```text
Changeset written at .versionflow/main/strong-otter-run-9044.md
```

Missing flags when prompts are off:

```bash
versionflow changeset
```

```text
error  Encountered 3 problem(s) with the command options:
  1. --packages is required when not running interactively
  2. One of --preset, --bump with --label, or --exclude-from-changelog is required when not running interactively
  3. --message is required when not running interactively
```

Conflicting flags:

```bash
versionflow changeset --packages @vf/widget --message x --preset feature --bump patch
```

```text
error  Encountered 1 problem(s) with the command options:
  1. --preset cannot be combined with --bump, --label or --exclude-from-changelog
```

## See also

- [Changesets](/concepts/changesets) for what a changeset means.
- [Changeset file format](/reference/changeset-file) for the front matter fields.
- [Configuration reference](/reference/config) for `changePresets`.
- [status](/commands/status) to preview the effect of your changesets.
- [Setup with an agent](/introduction/setup-with-an-agent#tell-agents-how-to-write-changesets) to have coding agents run this command with flags.
