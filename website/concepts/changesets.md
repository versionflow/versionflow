---
title: Changesets
description: What a changeset is, where it lives, and how it turns into a version bump and a changelog entry.
---

# Changesets

A changeset is a small markdown file that describes one change. It names the packages the change affects, the kind of bump, and a changelog message. You write changesets as you work. The `version` command reads them later and does the arithmetic.

```md [.versionflow/sdk/brave-lion-dance-0684.md]
---
packages:
  - '@acme/sdk'
bumpType: minor
changelogCategoryLabel: Features
---

Add a `retry` option to the client.
```

## What a changeset decides

- **The bump.** `bumpType` is `patch`, `minor`, or `major`. When several changesets target a package, the release takes the largest bump.
- **The changelog entry.** The message goes under the heading in `changelogCategoryLabel`.
- **The packages.** Every package in `packages` receives the bump.

The exact version arithmetic is in [Version bump rules](/concepts/version-bump-rules).

## Where they live

Changesets sit in `.versionflow/<flow>/`, next to the flow's [state file](/concepts/flow-state). A change that touches packages from several flows produces one file per flow.

## Excluded changesets

Some changes ship nothing, such as a refactor or a test fix. Mark these with `excludeFromChangelog: true`. An excluded changeset causes no bump and no changelog entry. It carries neither `bumpType` nor `changelogCategoryLabel`. See [An excluded changeset](/reference/changeset-file#an-excluded-changeset) for the file, and [Version bump rules](/concepts/version-bump-rules#changesets-excluded-from-the-changelog) for when `version` removes it.

## How they are consumed

`version` applies the bumps, writes the changelogs, and removes the released changesets. In a [prerelease flow](/concepts/release-flows#prerelease-flows), the changesets stay until the stable release, which includes all of them. The [flow state](/concepts/flow-state) records which ones a stage has already released.

## Create one

Run [`versionflow changeset`](/commands/changeset). It suggests the packages your branch touched and can apply a [change preset](/reference/config#change-presets). The full field list is in the [changeset file reference](/reference/changeset-file).
