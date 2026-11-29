---
title: version
description: Apply pending changesets by bumping package versions and updating changelogs.
---

# version

## What it does

`version` applies the unreleased changesets of the current branch. It bumps the `version` in each affected `package.json`, bumps dependents whose range no longer fits, updates `CHANGELOG.md` files and flow state, and removes the released changesets. A prerelease stage keeps its changesets until the stable release.

If any write fails, `version` restores every file it changed. Run [status](/commands/status) first to preview the result.

## Usage

```bash
versionflow version [options]
```

## Options

| Flag                  | Argument  | Default   | Description                                                                                                                                          |
| --------------------- | --------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `-f, --flows <flows>` | `<flows>` | all flows | Comma separated list of flows to version. By default versions all release flows. The current branch must be a release branch of every selected flow. |
| `--json`              |           | off       | Print the applied release as JSON to stdout.                                                                                                         |
| `--no-interactive`    |           | off       | Accepted by every command. This one never prompts.                                                                                                   |
| `-h, --help`          |           |           | Display help for the command.                                                                                                                        |
| `-v, --version`       |           |           | Print the CLI version.                                                                                                                               |

## When prompts are off

`version` never prompts, so it behaves the same with or without a terminal, and `--no-interactive` or `CI` change nothing.

## Exit status

| Code | Meaning                                                                                                                                                                                                   |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | The versions were applied, or there was nothing to release.                                                                                                                                               |
| 1    | Any failure: invalid config, an invalid changeset, unknown flow, a detached `HEAD`, a branch that a selected flow is not configured for, invalid same-version batches, or a write error (after rollback). |

`version` never prompts, so it never exits 130. See [Exit codes](/reference/exit-codes) for the scheme every command follows.

## JSON output

`--json` prints one document to stdout after the release is applied, instead of the summary. It is the [`status --json`](/commands/status#json-output) document for the plan that was applied, plus the files `version` touched, so it matches what `status --json` predicted on the same branch. Additions to it are non-breaking. Renames and removals are breaking.

When nothing releases, `version --json` still prints the document, with `hasReleases: false` and empty file lists. When a write fails, `version` rolls back, prints the error to stderr and nothing to stdout, and exits 1.

| Field                   | Type    | Description                                                                                                                                                          |
| ----------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hasReleases`           | boolean | Whether any package was released.                                                                                                                                    |
| `branch`                | string  | The current git branch.                                                                                                                                              |
| `flows[]`               | array   | One entry per selected flow, with the same fields as in [`status --json`](/commands/status#json-output). `pendingChangesets` lists the changesets this run consumed. |
| `packageJsonFiles`      | array   | `package.json` files written: new versions, and dependency ranges rewritten in packages that were not released.                                                      |
| `changelogFiles`        | array   | `CHANGELOG.md` files written or created.                                                                                                                             |
| `flowStateFiles`        | array   | Flow state files written or created. Only prerelease flows have one.                                                                                                 |
| `removedChangesetFiles` | array   | Changeset files deleted. Empty on a prerelease stage, which keeps its changesets.                                                                                    |

Every path is relative to the repository root, uses `/` separators and is sorted.

```bash
versionflow version --json
```

```json
{
  "hasReleases": true,
  "branch": "release/next",
  "flows": [
    {
      "name": "main",
      "type": "prerelease",
      "stage": "next",
      "prereleaseTag": "next",
      "pendingChangesets": [
        {
          "file": ".versionflow/main/able-ferret-sit-9868.md",
          "packages": ["@vf/widget"],
          "bumpType": "minor",
          "changelogCategoryLabel": "Features",
          "excludeFromChangelog": false,
          "message": "Next only"
        }
      ],
      "packagesToRelease": [
        {
          "name": "@vf/widget",
          "currentVersion": "1.1.0",
          "newVersion": "1.2.0-next.0",
          "bumpType": "minor",
          "reasons": ["changeset"],
          "changesetFiles": [".versionflow/main/able-ferret-sit-9868.md"]
        }
      ]
    }
  ],
  "packageJsonFiles": ["packages/widget/package.json"],
  "changelogFiles": ["packages/widget/CHANGELOG.md"],
  "flowStateFiles": [".versionflow/main/state.json"],
  "removedChangesetFiles": []
}
```

## Examples

Run on the `release/next` branch of a prerelease flow. `main` in the output is the flow's name, not a branch:

```bash
versionflow version
```

```text
main (prerelease: next)
  Packages
    @vf/widget  1.1.0 → 1.2.0-next.0
  Changesets
    Next only  able-ferret-sit-9868.md

```

The package now has version `1.2.0-next.0`, and the flow state records the released changeset:

```json
{
  "stages": {
    "next": {
      "releasedChangesets": ["able-ferret-sit-9868.md"]
    }
  }
}
```

Run on the stable branch. A changeset that is excluded from the changelog shows `(no release)`, and the other changesets decide the bump:

```text
main (stable)
  Packages
    @vf/widget  1.0.0 → 1.1.0
  Changesets
    a pending change to try the next stage on  a.md
    Add a retry option  polite-mussel-write-1198.md
    Tidy  strong-otter-run-9044.md (no release)
    Fix timeout  thirsty-squirrel-loiter-8861.md
  Removed changesets
    a.md
    polite-mussel-write-1198.md
    strong-otter-run-9044.md
    thirsty-squirrel-loiter-8861.md
```

An unknown flow:

```text
error  Invalid flows option. The following flow(s) are not defined in VersionFlow config: "nope"
```

## See also

- [status](/commands/status) to preview without writing.
- [Version bump rules](/concepts/version-bump-rules) for how the new version is computed.
- [Dependent bumps](/concepts/version-bump-rules#dependent-packages) for packages bumped because a dependency changed.
- [Flow state](/concepts/flow-state) for what `version` records.
- [publish](/commands/publish), the next command to run.
