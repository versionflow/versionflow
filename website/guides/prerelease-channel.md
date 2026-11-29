---
title: Prerelease channel
description: Release a package through next and beta stages and promote it to a stable version.
---

# Prerelease channel

Use a prerelease flow when you want users to try a version before it is stable. A package moves through named stages, each with its own branch, such as `next` then `beta`, and ends on a stable release. This guide walks one package through all three.

For how flows pick a stage, see [Release flows](/concepts/release-flows). For the exact version arithmetic, see [Version bump rules](/concepts/version-bump-rules). For the stage history VersionFlow keeps, see [Flow state](/concepts/flow-state).

The commands below run in a playground built from the `prerelease` preset. Run `pnpm playground prerelease` in a VersionFlow checkout, then `cd .playground`. See [Playground](/introduction/playground). The CLI is `./vf` there.

## Configure the stages

The preset has one stage, `next`. Add `beta` to `prereleaseStages` in `.versionflow/config.json`:

```json
{
  "releaseFlows": {
    "main": {
      "type": "prerelease",
      "include": ["@vf/widget"],
      "stableReleaseBranch": "main",
      "prereleaseStages": {
        "next": { "tag": "next", "releaseBranch": "release/next" },
        "beta": { "tag": "beta", "releaseBranch": "release/beta" }
      }
    }
  }
}
```

The flow is named `main`, which is a flow name and not a branch. Each stage has a `tag`, which becomes the version suffix and the npm dist-tag, and a `releaseBranch`. The branch you run `version` on picks the stage. Commit the change. The playground is a git repo.

## Enter `next`

The preset ships one pending changeset. Create the `next` branch and run `version`:

```bash
git checkout -b release/next
./vf version
```

```text
main (prerelease: next)
  Packages
    @vf/widget  1.0.0 → 1.1.0-next.0
  Changesets
    a pending change to try the next stage on  a.md
```

The changeset asked for a `minor` bump, so the package enters the `next` stage at `1.1.0`. The changeset is not removed. It stays until the stable release. Commit the result.

## Advance `next`

Add another change and run `version` again:

```bash
./vf changeset --packages @vf/widget --message "Fix flicker on resize" --preset fix
./vf version
```

```text
main (prerelease: next)
  Packages
    @vf/widget  1.1.0-next.0 → 1.1.0-next.1
  Changesets
    Fix flicker on resize  long-chicken-kiss-8632.md
```

Only the new changeset appears. The flow state remembers that `a.md` is already in `next`, so it is not counted twice:

```bash
cat .versionflow/main/state.json
```

```json
{
  "stages": {
    "next": {
      "releasedChangesets": ["a.md", "long-chicken-kiss-8632.md"]
    }
  }
}
```

Both changesets are still in `.versionflow/main/`. Commit.

## Switch to `beta`

Create the `beta` branch from `next` and run `version`:

```bash
git checkout -b release/beta
./vf version
```

```text
main (prerelease: beta)
  Packages
    @vf/widget  1.1.0-next.1 → 1.1.0-beta.0
  Changesets
    a pending change to try the next stage on  a.md
    Fix flicker on resize  long-chicken-kiss-8632.md
```

The suffix changes to `beta` and the counter resets to `0`. The main version stays `1.1.0`. Entering a new stage lists every changeset again, because the `beta` stage has not released any of them. The flow state now has an entry for each stage. Commit.

## Promote to stable

Merge the beta branch into the stable branch and run `version` there:

```bash
git checkout main
git merge release/beta
./vf version
```

```text
main (stable)
  Packages
    @vf/widget  1.1.0-beta.0 → 1.1.0
  Changesets
    a pending change to try the next stage on  a.md
    Fix flicker on resize  long-chicken-kiss-8632.md
  Removed changesets
    a.md
    long-chicken-kiss-8632.md
```

The suffix is dropped, whatever bump types the changesets hold. Both changesets are removed and the stage history is cleared:

```bash
cat .versionflow/main/state.json
```

```json
{
  "stages": {}
}
```

The package's `CHANGELOG.md` has an entry for every prerelease and one for `1.1.0` that lists all the changes:

```md
# @vf/widget

## 1.1.0

### Features

- a pending change to try the next stage on

### Fixes

- Fix flicker on resize

## 1.1.0-beta.0

...
```

## Publish each stage

`publish` picks the dist-tag from the branch. On `release/next` it publishes under `next`, on `release/beta` under `beta`, and on `main` under `latest`. Users opt in with `npm install @vf/widget@beta`. See [Publishing](/concepts/publishing#dist-tags).

## Check before you run

On a stage branch, `./vf status` previews the next version without writing anything. To preview the stable release from there, add `--branch` with the flow's `stableReleaseBranch`. See [Previewing a release](/guides/previewing-a-release).
