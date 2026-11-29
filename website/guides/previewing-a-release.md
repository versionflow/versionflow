---
title: Previewing a release
description: See what version would do on the current branch, and read it as JSON in scripts.
---

# Previewing a release

Run `status` before `version` to see which packages would be released, to which versions, and why. It writes nothing. It runs the same checks as `version`, so if `status` succeeds, `version` will too. Use the JSON form to gate a CI step or to post a summary on a pull request.

For every option, see [status](/commands/status). For how the branch selects a stage, see [Release flows](/concepts/release-flows).

The commands below run in a playground built from the `three-flows` preset. Run `pnpm playground three-flows` in a VersionFlow checkout, then `cd .playground`. See [Playground](/introduction/playground). The CLI is `./vf` there. Commit the starting state, so you can switch branches freely.

## Read the preview

```bash
./vf status
```

```text
Release preview — nothing has been written. Run "versionflow version" to apply it.

npm (stable)
  Packages
    @vf/lib  1.0.0 → 1.1.0
  Changesets
    a published package changes  a.md
  Removed changesets
    a.md

aws (stable)
  Packages
    @vf/service  1.0.0 → 1.0.1
  Changesets
    a private, never-published package changes  a.md
  Removed changesets
    a.md
```

Each flow lists the packages with their old and new versions, the changesets behind them, and the changesets `version` would remove. When no flow has a release, the command says so and exits with 0:

```text
Nothing to release — no unreleased changesets that require a version bump were found for the selected flows.
```

## Preview one flow

Limit the preview with `--flows`:

```bash
./vf status --flows npm
```

## Preview a prerelease stage

The branch picks the stage. On a stage's release branch, the preview shows the prerelease version. In the `three-flows` preset, the `next` flow has a stage on `release/next`. After adding a changeset on that branch:

```bash
git checkout -b release/next
./vf changeset --packages @vf/widget --message "Add dark mode" --preset feature
./vf status --flows next
```

```text
Release preview — nothing has been written. Run "versionflow version" to apply it.

next (prerelease: next)
  Packages
    @vf/widget  1.0.0 → 1.1.0-next.0
  Changesets
    Add dark mode  lazy-dog-go-0166.md
```

Name the flow here. Without `--flows`, `status` checks every flow, and the `npm` and `aws` flows do not accept `release/next`.

## Wrong branch

The command fails when any selected flow is not configured for the current branch. The error lists the flows that reject it and the branches each allows. For example:

```text
error  Cannot run "status" command from branch "feature/x".
  Flow "npm": allowed branch(es): main
  Flow "aws": allowed branch(es): main
  Flow "next": allowed branch(es): main, release/next

Please switch to a valid branch for the selected flow(s) and retry.
```

In this example, `./vf status --flows next` works on `release/next`. The exit code of the failure is 1. See [Exit status](/commands/status#exit-status).

## Preview another branch

To preview another branch without checking it out, pass `--branch`. It uses the working tree as it is and does not need the branch to exist, so a pull request job, or a CI job in a detached HEAD, can preview what `version` would do on a release branch:

```bash
./vf status --flows next --branch release/next
```

If no selected flow allows the branch you pass, the error says so and ends with `Pass a valid branch for the selected flow(s) to --branch and retry.`

## Use the JSON report

`--json` prints one document to stdout. The full field list is in [JSON output](/commands/status#json-output).

```bash
./vf status --flows npm --json
```

```json
{
  "hasReleases": true,
  "branch": "main",
  "flows": [
    {
      "name": "npm",
      "type": "stable",
      "stage": null,
      "prereleaseTag": null,
      "pendingChangesets": [
        {
          "file": ".versionflow/npm/a.md",
          "packages": ["@vf/lib"],
          "bumpType": "minor",
          "changelogCategoryLabel": "Features",
          "excludeFromChangelog": false,
          "message": "a published package changes"
        }
      ],
      "packagesToRelease": [
        {
          "name": "@vf/lib",
          "currentVersion": "1.0.0",
          "newVersion": "1.1.0",
          "bumpType": "minor",
          "reasons": ["changeset"],
          "changesetFiles": [".versionflow/npm/a.md"]
        }
      ]
    }
  ]
}
```

Exit code 0 does not mean there is a release. Read `hasReleases`. With [jq](https://jqlang.org/):

```bash
./vf status --json | jq -r '.flows[].packagesToRelease[] | "\(.name) \(.currentVersion) -> \(.newVersion)"'
```

```text
@vf/lib 1.0.0 -> 1.1.0
@vf/service 1.0.0 -> 1.0.1
```

As a gate in a script, `jq -e` exits with 1 when the value is `false`:

```bash
./vf status --json | jq -e .hasReleases
```

On a branch with no pending releases it prints `false` and exits with 1. With a release it prints `true` and exits with 0.

On a stage branch, `stage` and `prereleaseTag` hold the stage name and tag. On a stable branch they are `null`:

```bash
./vf status --flows next --json | jq -c '{branch, flows: [.flows[] | {name, stage, prereleaseTag}]}'
```

```json
{
  "branch": "release/next",
  "flows": [{ "name": "next", "stage": "next", "prereleaseTag": "next" }]
}
```
