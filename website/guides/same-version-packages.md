---
title: Same-version packages
description: Keep a group of packages on one version with sameVersionPackages.
---

# Same-version packages

Use `sameVersionPackages` when a group of packages must always carry the same version, for example a core library and its plugins that are tested only against each other. Bump one and the others follow.

For the exact rules, see [Linked packages](/concepts/version-bump-rules#linked-packages). For the config field, see [Same-version packages](/reference/config#same-version-packages).

The commands below run in a playground built from the `simple` preset. Run `pnpm playground simple` in a VersionFlow checkout, then `cd .playground`. See [Playground](/introduction/playground). The CLI is `./vf` there.

## Declare a batch

Add `sameVersionPackages` to the flow in `.versionflow/config.json`. It is a list of batches. Each batch lists two or more packages from that flow's `include`:

```json
{
  "releaseFlows": {
    "stable": {
      "type": "stable",
      "include": ["@vf/app", "@vf/ui"],
      "releaseBranch": "main",
      "sameVersionPackages": [["@vf/app", "@vf/ui"]]
    }
  }
}
```

A package can be in one batch only, and a batch cannot span flows. `init` offers to create batches and refuses packages that are on different versions.

## Bump one member

Delete the preset's pending changeset (`rm .versionflow/stable/a.md`) and write a changeset that names only `@vf/ui`:

```bash
./vf changeset --packages @vf/ui --message "Add a Button component" --preset feature
./vf status
```

```text
Release preview — nothing has been written. Run "versionflow version" to apply it.

stable (stable)
  Packages
    @vf/app  1.0.0 → 1.1.0
    @vf/ui  1.0.0 → 1.1.0
  Changesets
    Add a Button component  slow-badger-build-3779.md
  Removed changesets
    slow-badger-build-3779.md
```

`@vf/app` has no changeset, but it is in the batch, so it follows. [Linked packages](/concepts/version-bump-rules#linked-packages) says which bump the batch gets when its members have different bump types, and which bumps count.

After `./vf version`, both `package.json` files say `1.1.0`. The changelogs differ:

```md
# @vf/app

## 1.1.0
```

```md
# @vf/ui

## 1.1.0

### Features

- Add a Button component
```

`@vf/app` got a version heading with no entries.

## Prereleases

The same rule covers a batch in a prerelease flow. See [Prerelease channel](/guides/prerelease-channel) for the commands.

## When members drift apart

When the members of a batch are on different versions, `version` and `status` stop with this error:

```text
error  Encountered 1 problem(s) while checking linked package versions in .versionflow/config.json:
  1. Packages linked by "sameVersionPackages" must be on the same version before a release:
    releaseFlows.stable.sameVersionPackages.0
      @vf/app  1.0.0
      @vf/ui  1.2.0
```

Put the members back on a common version and run the command again.
