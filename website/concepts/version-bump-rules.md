---
title: Version bump rules
description: The exact rules that turn a bump type and a release stage into a new package version.
---

# Version bump rules

The `version` command computes each package's new version from three things: the `bumpType` of its changesets, the version in `package.json` and the release stage of the current branch.

## Stable release flow

Packages in a stable release flow (`"type": "stable"` in `config.json`) are bumped according to SemVer.

A `patch` increases the third number: `1.0.0 -> 1.0.1`, `0.10.14 -> 0.10.15`.

A `minor` increases the second number and sets the third to `0`: `1.0.0 -> 1.1.0`, `0.10.14 -> 0.11.0`.

A `major` increases the first number and sets the second and third to `0`: `1.0.0 -> 2.0.0`, `0.10.14 -> 1.0.0`.

A version that has a prerelease suffix loses the suffix and keeps its numbers, whatever the bump type: `1.2.3-next.0 -> minor -> 1.2.3`.

## Prerelease flow

For packages in a prerelease flow (`"type": "prerelease"` in `config.json`), the new version depends on:

- The current release stage: `stable` or one of the prerelease stages. The branch that `version` runs on decides it, based on the config.
- The version of the package in `package.json`.
- The `bumpType` in the changeset.

### Stable stage

A version without a prerelease suffix is bumped by the stable release flow rules above.

A version with a prerelease suffix, such as `1.0.0-next.0`, is a prerelease being promoted to a stable release. The suffix is removed, whatever the bump types in the changesets: `1.0.0-next.0 -> 1.0.0`, `0.14.0-beta.12 -> 0.14.0`.

### Prerelease stage

**A version without a prerelease suffix** enters the prerelease stage from a stable release. The version is bumped and the stage's suffix is added. `patch` and `minor` changesets start a prerelease of the next minor version. A `major` changeset starts a prerelease of the next major version: `1.0.0 -> patch -> 1.1.0-next.0`, `0.14.15 -> minor -> 0.15.0-next.0`, `1.0.0 -> major -> 2.0.0-next.0`, `0.14.15 -> major -> 1.0.0-next.0`.

**A version with the current stage's suffix** always gets a higher prerelease number.

- A `patch` changeset leaves the main version numbers unchanged: `1.1.0-next.0 -> patch -> 1.1.0-next.1`.
- A `minor` changeset leaves the main version numbers unchanged when the patch number is already `0`: `1.2.0-next.4 -> minor -> 1.2.0-next.5`. With a non-zero patch number, the package moves to the next minor version and the patch number resets to `0`: `1.2.3-next.4 -> minor -> 1.3.0-next.5`.
- A `major` changeset leaves the main version numbers unchanged when the version is already on an `x.0.0` core version: `1.0.0-next.0 -> major -> 1.0.0-next.1`. Otherwise the package moves to the next major version and the minor and patch numbers reset to `0`: `1.2.0-next.0 -> major -> 2.0.0-next.1`.

**A version with another stage's suffix** enters the current stage from that stage, for example from `alpha` to `beta`. The suffix is replaced with the current stage's suffix and the prerelease number resets to `0`.

- A `patch` changeset leaves the main version numbers unchanged: `1.0.0-alpha.13 -> patch -> 1.0.0-beta.0`.
- A `minor` changeset leaves the main version numbers unchanged when the patch number is already `0`: `1.2.0-alpha.13 -> minor -> 1.2.0-beta.0`. With a non-zero patch number, the package moves to the next minor version and the patch number resets to `0`: `1.2.3-alpha.13 -> minor -> 1.3.0-beta.0`.
- A `major` changeset leaves the main version numbers unchanged when the version is already on an `x.0.0` core version: `1.0.0-alpha.13 -> major -> 1.0.0-beta.0`, `2.0.0-alpha.13 -> major -> 2.0.0-beta.0`. Otherwise the package moves to the next major version and the minor and patch numbers reset to `0`: `1.1.0-alpha.13 -> major -> 2.0.0-beta.0`.

## Dependent packages

A package that no changeset names can still need a release. It gets a `patch` bump when both of these hold:

1. A package in its dependencies gets any version bump.
2. The new version of that dependency falls outside the version range the dependent declares.

The range in the dependent's `package.json` is also rewritten so that it includes the new version. A dependent whose range still accepts the new version is left alone.

The bump cascades: a dependent that gets a bump puts its own dependents through the same check.

Only packages in flows released in the same run are bumped. A dependent in a flow that is not part of the run keeps its version. See [Several flows in one repository](/concepts/release-flows#several-flows-in-one-repository).

**Which dependency fields count.** Only `dependencies`, `peerDependencies` and `optionalDependencies` trigger a bump. A package that depends on a released package only through `devDependencies` is never bumped, and a dev dependency never passes a bump on to further dependents, because a build-time dependency is invisible to consumers of the package. The range in `devDependencies` is still rewritten when the new version falls outside it.

A dependency listed in several fields, such as both `peerDependencies` and `devDependencies`, is checked once per field. The dependent is bumped if any non-dev field triggers it, and every field whose range the new version leaves gets its range rewritten.

**Which specifiers count.** Only specifiers that a version can be checked against are evaluated: semver ranges, with or without the `workspace:` prefix, and the wildcard `workspace:` specifiers described below. Any other specifier is left alone: a `file:`, `link:`, `npm:` alias, git URL or dist-tag such as `next` never triggers a bump and is never rewritten.

### The `workspace:` wildcard exception

A wildcard `workspace:` specifier (`workspace:*`, `workspace:^` or `workspace:~`) accepts any version of the dependency, so the out-of-range condition can never hold for it. The dependent gets its bump anyway, whenever the dependency is released.

The reason is that pnpm and Yarn rewrite a wildcard `workspace:` specifier to the dependency's real version at publish time. `workspace:*` becomes the exact published version, and `workspace:^` and `workspace:~` become `^` and `~` plus that version. The text in the repository never changes and no range rewrite is recorded, but the published manifest always tracks the dependency's version. The dependent's published package changes every time the dependency does, so it must be released alongside it.

A pinned workspace specifier that already includes a version, such as `workspace:^1.0.0`, is not part of this exception. Only the `workspace:` prefix is stripped at publish time, so it behaves like a plain `^1.0.0` range and follows the ordinary out-of-range rule, including the range rewrite.

## Linked packages

A release flow can declare `sameVersionPackages`: batches of packages that always carry the same version.

```json
{
  "releaseFlows": {
    "stable": {
      "type": "stable",
      "releaseBranch": "main",
      "include": ["@scope/core", "@scope/ui", "@scope/docs"],
      "sameVersionPackages": [["@scope/core", "@scope/ui"]]
    }
  }
}
```

When any member of a batch is bumped, every other member is bumped to the same version. The rule is stated on bump types, not versions: the highest bump type held by any member becomes the bump type of all of them, and the ordinary rules above then produce the version. A linked package's version is not computed differently in any other way. A batch inside a prerelease stage enters, advances, switches stages and promotes to stable exactly as an unlinked package does.

Any bump counts, not only one a changeset asked for. A member that is bumped only because one of its own dependencies was released still pulls the rest of its batch along, and the batch's own dependents see the resulting versions in the same run.

A member bumped only to stay in sync, with no changeset naming it and no dependency of its own released, gets a version entry in its `CHANGELOG.md` with no body, because nothing about it changed:

```markdown
## 1.3.0
```

**Members must already share a version.** `versionflow version` checks every batch in the flows it selects before it writes anything, and fails without touching a file if a batch has drifted apart. `versionflow init` refuses to link packages that are not already on the same version, so drift means a hand-edited `package.json` or `config.json`, or a bad merge. Put the members back on a common version and run the command again.

A batch cannot span flows: `sameVersionPackages` is declared inside a flow, every member must appear in that flow's `include`, and a package can belong to only one flow.

## Changesets excluded from the changelog

A changeset with `excludeFromChangelog: true` in its front matter records a change that ships nothing. It produces no version bump and no changelog entry. [Changeset file](/reference/changeset-file#an-excluded-changeset) has the format.

If every unreleased changeset for a run is excluded, `versionflow version` does nothing at all. No `package.json`, flow state or changeset file is touched, and the changesets stay on disk until a release that ships something removes them.

This check spans every flow in the run, not only the flow the excluded changesets belong to. A run that releases something for any selected flow consumes the excluded changesets of every selected flow, even a flow that on its own would have shipped nothing. So the flows selected together with `--flows` determine when excluded changesets are removed.

A [change preset](/reference/config#change-presets) can be excluded in the same way.
