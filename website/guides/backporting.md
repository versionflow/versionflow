---
title: Backporting
description: Ship a fix to an older release line while a newer one is current.
---

# Backporting

Use this when a newer major is current on `main` and you still ship fixes for the previous one. The older line gets its own maintenance branch. That branch carries its own copy of `.versionflow/config.json`, so it releases from itself and publishes under its own dist-tag. `latest` keeps pointing at the current line.

For how branches select flows, see [Release flows](/concepts/release-flows). For how `publish` picks the dist-tag, see [Publishing](/concepts/publishing#dist-tags).

The commands below run in a playground built from the `simple` preset, where `@vf/app` depends on `@vf/ui`. Run `pnpm playground simple` in a VersionFlow checkout, then `cd .playground`. See [Playground](/introduction/playground). The CLI is `./vf` there. Start the playground registry in a second terminal with `pnpm playground:registry`.

## The starting point

Release `@vf/ui` 1.1.0 from `main`, then a breaking change as 2.0.0:

```bash
./vf version && git add -A && git commit -m "Release 1.1.0"
./vf publish --yes

./vf changeset --packages @vf/ui --message "Remove the deprecated Button size prop" --preset breaking
git add -A && git commit -m "Remove the deprecated Button size prop"
./vf version && git add -A && git commit -m "Release 2.0.0"
./vf publish --yes
```

`latest` now points at `2.0.0`. Then a fix lands on `main`, with its changeset:

```bash
./vf changeset --packages @vf/ui --message "Fix focus ring on Button" --preset fix
git add -A && git commit -m "Fix focus ring on Button"
```

The fix should also ship for 1.x users.

## Cut the maintenance branch

Branch from the release commit of the older line. `publish` tagged it as `pkg@version`. With `gitTags: false`, use the commit hash from `git log` instead:

```bash
git checkout -b v1.x @vf/ui@1.1.0
```

On that branch, point the flow at the branch and give it a dist-tag. Make both changes in one commit:

```json [.versionflow/config.json]
{
  "releaseFlows": {
    "stable": {
      "type": "stable",
      "include": ["@vf/app", "@vf/ui"],
      "releaseBranch": "v1.x",
      "distTag": "v1-lts"
    }
  }
}
```

```bash
git add -A && git commit -m "Maintain 1.x on v1.x"
```

`main`'s config is unchanged. Each branch reads its own config, so `main` keeps releasing from `main` under `latest`, and `v1.x` releases from `v1.x` under `v1-lts`.

The dist-tag cannot be `v1` or `1.x`. npm refuses tags that are valid SemVer ranges, because `npm install @vf/ui@v1` reads them as a range. Use a name such as `v1-lts` or `latest-1`. See [`distTag`](/reference/config#disttag).

## Cherry-pick the fix

Cherry-pick the fix commit from `main`. It brings its changeset in `.versionflow/stable/` with it:

```bash
git cherry-pick <fix commit>
```

Cherry-picks almost never conflict on `config.json`. A fix commit touches code and adds a changeset, not the config.

## Release from the maintenance branch

Run `version` and `publish` on `v1.x`, as you would on `main`:

```bash
./vf version
```

```text
stable (stable)
  Packages
    @vf/ui  1.1.0 → 1.1.1
  Changesets
    Fix focus ring on Button  whole-sparrow-explore-8434.md
  Removed changesets
    whole-sparrow-explore-8434.md
```

```bash
git add -A && git commit -m "Release 1.1.1"
./vf publish --yes
```

The plan shows the `v1-lts` tag:

```text
Registry: http://127.0.0.1:4873/

stable
  To publish
    @vf/ui  1.1.1  (v1-lts)
  Already published
    @vf/app  1.0.0
```

The registry now has both lines:

```bash
npm dist-tag ls @vf/ui
```

```text
latest: 2.0.0
v1-lts: 1.1.1
```

1.x users get the fix with `npm install @vf/ui@v1-lts`, or with a `^1.1.0` range.

## Main lists the fix too

The changeset is still pending on `main`. The next release there lists the fix again:

```bash
git checkout main
./vf status
```

```text
Release preview — nothing has been written. Run "versionflow version" to apply it.

stable (stable)
  Packages
    @vf/ui  2.0.0 → 2.0.1
  Changesets
    Fix focus ring on Button  whole-sparrow-explore-8434.md
  Removed changesets
    whole-sparrow-explore-8434.md
```

That is correct for diverging lines. Each line's changelog records the fix in the release that shipped it on that line.

## Do not merge the maintenance branch into main

A merge from `v1.x` into `main` brings `"releaseBranch": "v1.x"` and `"distTag": "v1-lts"` into `main`'s config. The config change merges without a conflict, so it is easy to miss. `version` on `main` then fails:

```text
error  Cannot run "version" command from branch "main".
  Flow "stable": allowed branch(es): v1.x
```

Move fixes between lines with cherry-picks only. If a fix starts on the maintenance branch, cherry-pick it to `main` the same way.

## If you forget the dist-tag

Without `distTag`, the maintenance branch would publish under `latest` and move it back to the older line. [The `latest` guard](/concepts/publishing#the-latest-guard) stops `publish`:

```text
error  Publish failed: Refusing to move the "latest" dist-tag to a lower version. Nothing was published.
  @vf/ui 1.1.1 (flow "stable") — "latest" is 2.0.0
Releasing an older line from a maintenance branch? Set "distTag" on the stable flow in that branch's .versionflow/config.json (e.g. "v1-lts"). See https://versionflow.github.io/versionflow/guides/backporting
```

Add `distTag` to the branch's config, commit, and run `publish` again.

## Several lines

Each older line gets its own branch and its own dist-tag, such as `v1.x` with `v1-lts` and `v2.x` with `v2-lts`. Cherry-pick a fix to each branch that needs it and release each one separately.

## Hotfixing the stable branch of a prerelease flow

A prerelease flow can be partway through a prerelease on `main` when a fix has to ship as a stable patch. Take a flow whose stage releases from `main` and whose `stableReleaseBranch` is `stable`, like the `app` flow in [Release flows](/concepts/release-flows#prerelease-flows). The stable branch already releases from itself, so it needs no config change.

Cherry-pick the fix from `main` to `stable` and release it there:

```bash
git checkout stable
git cherry-pick <fix commit>
./vf version && git add -A && git commit -m "Release 1.2.1"
./vf publish --yes
```

The fix publishes under `latest` as a patch of the current stable version, and `version` removes its changeset on `stable`.

Then bring the release back to `main`. In one pull request, add the new entry from `stable`'s `CHANGELOG.md` to `main`'s, and delete the fix's changeset on `main`:

```bash
git checkout -b changelog-1.2.1 main
git rm .versionflow/app/<fix changeset>.md
```

`main` merges into `stable` for its next stable release. A changeset left on `main` would come back with that merge, and that release would list the fix again, although `1.2.1` already shipped it.

That merge conflicts on each released package's `package.json` and `CHANGELOG.md`. `stable` has `1.2.1`, and `main` has a prerelease version such as `1.3.0-next.2`. Keep `main`'s prerelease versions in `package.json`. `version` on `stable` then promotes them by dropping the suffix, and the next prerelease on `main` continues from them. In `CHANGELOG.md`, keep `main`'s prerelease entries and the `1.2.1` entry from `stable`, once.

This differs from [Main lists the fix too](#main-lists-the-fix-too). A maintenance branch diverges from `main` and never merges back, so each line records the fix in its own release, and `main` listing it again is correct. A prerelease flow's stable branch is the same line as `main`, so the fix belongs in one release only.
