---
title: status
description: Preview the versions and changelog entries that version would produce, without writing anything.
---

# status

## What it does

`status` shows what `version` would do on the current branch. It lists the pending changesets and the new version of every package that would be released. It writes nothing. `status` runs the same checks as `version`, so a successful `status` means `version` would succeed.

`--branch <name>` previews as if on another branch, using the working tree as it is. It replaces only the branch that picks the flows and stage. Git is not asked for the current branch, so it works in a detached HEAD, and the branch does not have to exist. Only `status` has this option: `version` and `publish` always run on the real branch.

Use `--json` for a machine-readable report.

## Usage

```bash
versionflow status [options]
```

## Options

| Flag                  | Argument  | Default        | Description                                                                      |
| --------------------- | --------- | -------------- | -------------------------------------------------------------------------------- |
| `-f, --flows <flows>` | `<flows>` | all flows      | Comma separated list of flows to preview. By default previews all release flows. |
| `--branch <name>`     | `<name>`  | current branch | Preview as if on this branch instead of the current one.                         |
| `--json`              |           | off            | Print the preview as JSON to stdout.                                             |
| `--no-interactive`    |           | off            | Accepted by every command. This one never prompts.                               |
| `-h, --help`          |           |                | Display help for the command.                                                    |
| `-v, --version`       |           |                | Print the CLI version.                                                           |

## When prompts are off

`status` never prompts, so it behaves the same with or without a terminal, and `--no-interactive` or `CI` change nothing. Use `--json` for output that scripts can parse.

## Exit status

| Code | Meaning                                                                                                                                                                                                           |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | The preview was printed, including when there is nothing to release.                                                                                                                                              |
| 1    | Any failure: invalid config, an invalid changeset, unknown flow, an empty `--branch`, a detached `HEAD` without `--branch`, a branch that a selected flow is not configured for, or invalid same-version batches. |

Exit status 0 does not mean there are releases. Read `hasReleases` in the JSON report to find out. `status` never prompts, so it never exits 130. See [Exit codes](/reference/exit-codes) for the scheme every command follows.

## JSON output

`--json` prints one document to stdout. Additions to it are non-breaking. Renames and removals are breaking.

| Field                         | Type                   | Description                                                                                                             |
| ----------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `hasReleases`                 | boolean                | Whether any package would be released.                                                                                  |
| `branch`                      | string                 | The current git branch, or the `--branch` value.                                                                        |
| `flows[].name`                | string                 | Flow name.                                                                                                              |
| `flows[].type`                | `stable`, `prerelease` | Flow type.                                                                                                              |
| `flows[].stage`               | string or `null`       | The prerelease stage for this branch. `null` for stable flows and on a prerelease flow's stable branch.                 |
| `flows[].prereleaseTag`       | string or `null`       | The stage tag. `null` whenever `stage` is `null`.                                                                       |
| `flows[].pendingChangesets[]` | array                  | Each pending changeset, with the fields of a [`changeset --json`](/commands/changeset#json-output) entry except `flow`. |
| `flows[].packagesToRelease[]` | array                  | Each package: `name`, `currentVersion`, `newVersion`, `bumpType`, `reasons`, `changesetFiles`.                          |

`file` is relative to the repository root and uses `/` separators.

## Examples

Preview on the stable branch. In these examples `main` is the name of the flow, not a branch:

```bash
versionflow status
```

```text
Release preview — nothing has been written. Run "versionflow version" to apply it.

main (stable)
  Packages
    @vf/widget  1.0.0 → 1.1.0
  Changesets
    a pending change to try the next stage on  a.md
    Add a retry option  polite-mussel-write-1198.md
  Removed changesets
    a.md
    polite-mussel-write-1198.md
```

Preview on a prerelease branch. The stage `next` produces a prerelease version:

```text
main (prerelease: next)
  Packages
    @vf/widget  1.1.0 → 1.2.0-next.0
  Changesets
    Next only  able-ferret-sit-9868.md
```

Get the report as JSON. This example comes from a different repository state than the text example above:

```bash
versionflow status --json
```

```json
{
  "hasReleases": true,
  "branch": "main",
  "flows": [
    {
      "name": "main",
      "type": "prerelease",
      "stage": null,
      "prereleaseTag": null,
      "pendingChangesets": [
        {
          "file": ".versionflow/main/a.md",
          "packages": ["@vf/widget"],
          "bumpType": "minor",
          "changelogCategoryLabel": "Features",
          "excludeFromChangelog": false,
          "message": "a pending change to try the next stage on"
        }
      ],
      "packagesToRelease": [
        {
          "name": "@vf/widget",
          "currentVersion": "1.0.0",
          "newVersion": "1.1.0",
          "bumpType": "minor",
          "reasons": ["changeset"],
          "changesetFiles": [".versionflow/main/a.md"]
        }
      ]
    }
  ]
}
```

Preview a prerelease flow's stable release from a pull request branch, or from a detached HEAD in CI. The human output starts with `Previewing as branch "main".`; the JSON report's `branch` is `main`:

```bash
versionflow status --branch main --json
```

An unknown flow:

```text
error  Invalid flows option. The following flow(s) are not defined in VersionFlow config: "nope"
```

## See also

- [version](/commands/version), which applies the preview.
- [Release flows](/concepts/release-flows) for how the branch selects a stage.
- [Dependent bumps](/concepts/version-bump-rules#dependent-packages) for the `reasons` values.
