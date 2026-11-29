---
title: Migrating from Changesets
description: Move a monorepo from Changesets v3 to VersionFlow, with an agent prompt, manual steps, and a mapping for every config option.
---

# Migrating from Changesets

This page covers Changesets v3 (`@changesets/cli` 3.x). It has three parts. The first is a prompt that hands the migration to a coding agent. The second is a manual walkthrough. The third is the reference both rely on: a concept table, every `config.json` option, pending changesets, and prerelease state.

## Let an agent do it

Paste this prompt into your coding agent, or use one of the "Open in" actions.

```prompt title="Migrate from Changesets" actions="claude,cursor,chatgpt"
Migrate this repository from Changesets v3 to VersionFlow.

First read https://versionflow.github.io/versionflow/migrating-from-changesets and https://versionflow.github.io/versionflow/reference/config. The full docs are in https://versionflow.github.io/versionflow/llms-full.txt.

Convert .changeset/config.json, the pending changesets and any prerelease state as the page describes. Check the result with `versionflow validate`, then with `versionflow status`. Do not delete .changeset until I confirm. List every option that has no equivalent.
```

The agent reads this page and the config reference, then does the steps in [Migrate by hand](#migrate-by-hand).

### What to check afterwards

- `.versionflow/config.json` has one flow per release line, and every package you publish is in exactly one flow's `include`.
- Every option from your old config is either mapped or listed as having no equivalent. Read that list. Some gaps change behavior, such as `changelog` plugins.
- Each pending changeset became one or more files in `.versionflow/<flow>/`, and each file has a `bumpType` and a `changelogCategoryLabel`.
- `versionflow status` on a release branch shows the versions you expect.
- CI no longer calls `changeset`. Nothing in CI relies on `changesets/action`. CI pushes the git tags `publish` creates, as it did after `changeset publish`.

## Migrate by hand

1. **Finish what you can with Changesets.** Run `changeset version` and `changeset publish` for anything ready. Fewer pending changesets means less to convert.
2. **Install VersionFlow.** Add `@versionflow/cli` as a dev dependency of the workspace root. It provides the `versionflow` command.

   ::: code-group

   ```bash [pnpm]
   pnpm add -D -w @versionflow/cli
   ```

   ```bash [npm]
   npm install -D @versionflow/cli
   ```

   ```bash [yarn]
   yarn add -D @versionflow/cli
   ```

   :::

3. **Create the config.** For a stable-only repository, run `versionflow init --yes --release-branch main`, using your own release branch. It writes `.versionflow/config.json` with one stable flow named `default` that includes every workspace package. See [init](/commands/init). For a prerelease migration, run `init --yes --release-branch main` and then edit the flow into a prerelease flow, or write the config directly as shown in [Prerelease state](#prerelease-state). Branch names are arbitrary: a stage can live on `main` while the stable release comes from a branch named `stable`. Every configured branch must exist before you run commands on it, so create missing ones from `main`.
4. **Translate your options.** Go through [`config.json` option by option](#config-json-option-by-option). Edit `include` so it lists only the packages you want versioned. After `init --yes` it also holds private packages and packages your Changesets config lists under `ignore`, so remove the ones that should not be versioned. `versionflow validate` does not check this.
5. **Convert pending changesets.** Follow [Pending changesets](#pending-changesets).
6. **Convert prerelease state.** If `.changeset/pre.json` exists, follow [Prerelease state](#prerelease-state).
7. **Keep your changelogs.** VersionFlow reads each existing `CHANGELOG.md` and inserts new entries below the first line. Old entries stay as they are.
8. **Check the plan.** Switch to a release branch and run [`versionflow status`](/commands/status). It shows the versions `version` would write. Nothing is changed. `.versionflow/` is tracked in git like the rest of the repository. Commit it once [`versionflow validate`](/commands/validate) passes. An agent leaves that commit to you.
9. **Switch CI and scripts.** Replace `changeset add`, `changeset version` and `changeset publish` with [`versionflow changeset`](/commands/changeset), [`versionflow version`](/commands/version) and [`versionflow publish`](/commands/publish). Use `publish --yes` in CI. There is no VersionFlow equivalent of `changesets/action`.
10. **Remove Changesets.** Delete the `.changeset/` directory, uninstall `@changesets/cli` and any `@changesets/changelog-*` package, and drop the `changeset` scripts.

## Concept mapping

| Changesets                                 | VersionFlow                                                                      | Notes                                                                                                                                                                                                                          |
| ------------------------------------------ | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.changeset/config.json`                   | `.versionflow/config.json`                                                       | A different schema. Unknown keys are rejected, so a Changesets config does not validate as it is. See the [config reference](/reference/config).                                                                               |
| One release process for the repo           | [Release flows](/concepts/release-flows)                                         | Each flow has its own branch and its own packages. A package belongs to one flow.                                                                                                                                              |
| Changeset file in `.changeset/`            | [Changeset file](/reference/changeset-file) in `.versionflow/<flow>/`            | One bump type per file, plus a changelog label. See [Pending changesets](#pending-changesets).                                                                                                                                 |
| `"pkg": minor` in front matter             | `packages`, `bumpType`, `changelogCategoryLabel`                                 | The bump moved from a per-package value to one value per file.                                                                                                                                                                 |
| Empty changeset (`changeset add --empty`)  | A changeset with `excludeFromChangelog: true`                                    | It names its packages and causes no bump and no changelog entry. See [Changesets](/concepts/changesets#excluded-changesets).                                                                                                   |
| `changeset add`                            | [`versionflow changeset`](/commands/changeset)                                   | Flags answer the prompts. Change presets supply a bump type and label.                                                                                                                                                         |
| `changeset status`                         | [`versionflow status`](/commands/status)                                         | It previews the release for the current branch and runs only on a release branch. It has no `--since` option. `--json` prints it as JSON. To check changesets on any branch, use [`versionflow validate`](/commands/validate). |
| `changeset version`                        | [`versionflow version`](/commands/version)                                       | It restores every file it touched if a write fails.                                                                                                                                                                            |
| `changeset publish`                        | [`versionflow publish`](/commands/publish)                                       | It skips versions already on the registry. It creates local git tags `<name>@<version>`, as Changesets does. See [Git tags](/concepts/publishing#git-tags).                                                                    |
| `changeset publish --tag <name>`           | No flag                                                                          | The dist-tag comes from the flow and branch, or a stable flow's `distTag`. See [Publishing](/concepts/publishing#dist-tags).                                                                                                   |
| `changeset publish-plan`                   | `versionflow publish --dry-run`                                                  | It prints the plan and publishes nothing.                                                                                                                                                                                      |
| `changeset pre enter <tag>` and `pre exit` | A [prerelease flow](/concepts/release-flows#prerelease-flows) with stages        | The git branch picks the stage. There is no mode to enter or exit. See [Prerelease state](#prerelease-state).                                                                                                                  |
| `.changeset/pre.json`                      | `prereleaseStages` in the config and the [flow state](/concepts/flow-state)      | VersionFlow stores the tag and branch in the config and the released changesets in `state.json`.                                                                                                                               |
| `.changeset/pre/` folder                   | The flow folder `.versionflow/<flow>/` plus `releasedChangesets` in `state.json` | Prerelease changesets stay until the stable release.                                                                                                                                                                           |
| `changeset version --snapshot`             | [`versionflow publish-snapshot`](/commands/publish-snapshot)                     | It publishes `0.0.0-<timestamp>` and leaves the repo unchanged.                                                                                                                                                                |
| `fixed`                                    | `sameVersionPackages`                                                            | See [fixed](#fixed).                                                                                                                                                                                                           |
| `linked`                                   | No equivalent                                                                    | See [linked](#linked).                                                                                                                                                                                                         |
| Changelog generators (`changelog`)         | A fixed format with user-defined category headings                               | No plugin API. See [changelog](#changelog).                                                                                                                                                                                    |
| Dependent bumps                            | [Dependent bumps](/concepts/version-bump-rules#dependent-packages)               | Range-aware. See [updateInternalDependencies](#updateinternaldependencies).                                                                                                                                                    |
| `changeset pack`                           | No equivalent                                                                    | VersionFlow has no pack command.                                                                                                                                                                                               |
| `changeset tag`                            | No separate command                                                              | `publish` creates the tags. A re-run creates any that are missing. See [Git tags](/concepts/publishing#git-tags).                                                                                                              |
| `changesets/action`                        | No equivalent                                                                    | Run the commands from your own CI job. See [Releasing from CI](/guides/releasing-from-ci).                                                                                                                                     |

## `config.json` option by option

Every option in the Changesets v3 config has a row here. An option you did not set uses the Changesets default, shown in the table. Older configs may also hold a `prettier` option. Changesets v3 replaced it with `format`, so see [format](#format).

| Changesets option                                                                 | Default                          | VersionFlow                              |
| --------------------------------------------------------------------------------- | -------------------------------- | ---------------------------------------- |
| [`changelog`](#changelog)                                                         | `"@changesets/cli/changelog"`    | No equivalent                            |
| [`commit`](#commit)                                                               | `false`                          | No equivalent                            |
| [`fixed`](#fixed)                                                                 | `[]`                             | `sameVersionPackages`                    |
| [`linked`](#linked)                                                               | `[]`                             | No equivalent                            |
| [`access`](#access)                                                               | `"restricted"`                   | No option. Set `publishConfig.access`    |
| [`baseBranch`](#basebranch)                                                       | `"main"`                         | `releaseBranch` of each flow             |
| [`updateInternalDependencies`](#updateinternaldependencies)                       | `"patch"`                        | No option                                |
| [`ignore`](#ignore)                                                               | `[]`                             | Leave the package out of `include`       |
| [`privatePackages`](#privatepackages)                                             | `{ version: false, tag: false }` | `include`, `private: true` and `gitTags` |
| [`bumpVersionsWithWorkspaceProtocolOnly`](#bumpversionswithworkspaceprotocolonly) | `false`                          | No equivalent                            |
| [`snapshot`](#snapshot)                                                           | `{}`                             | `snapshot.registry` and `snapshot.tag`   |
| [`changedFilePatterns`](#changedfilepatterns)                                     | `["**"]`                         | No equivalent                            |
| [`format`](#format)                                                               | `"auto"`                         | No equivalent                            |
| [`___experimentalUnsafeOptions_WILL_CHANGE_IN_PATCH`](#experimental-options)      | `{}`                             | No equivalent                            |

### changelog

**No equivalent.** VersionFlow writes one fixed format to each package's `CHANGELOG.md`: a `## <version>` heading, then a `### <label>` heading for each `changelogCategoryLabel`, then one bullet per changeset. There is no generator plugin, no commit or PR links, and no way to turn changelogs off. To keep the Changesets look, use the labels `Major Changes`, `Minor Changes` and `Patch Changes` when you convert changesets. To add links, edit the changelogs after `version` runs.

### commit

**No equivalent.** `changeset` and `version` never run `git commit`. Commit the result yourself or in your CI job.

### fixed

**Becomes `sameVersionPackages`.** Put each group in the `sameVersionPackages` array of the flow that holds those packages. Every member must also be in that flow's `include`.

```json [.changeset/config.json]
{ "fixed": [["@acme/button", "@acme/theme"]] }
```

```json [.versionflow/config.json]
{
  "releaseFlows": {
    "default": {
      "type": "stable",
      "releaseBranch": "main",
      "include": ["@acme/button", "@acme/theme", "@acme/docs"],
      "sameVersionPackages": [["@acme/button", "@acme/theme"]]
    }
  }
}
```

Members must already share a version when you start, so set the versions equal first. See [Linked packages](/concepts/version-bump-rules#linked-packages) for the rules.

### linked

**No equivalent.** Changesets `linked` keeps versions aligned only for packages that are released, and lets the others stay behind. VersionFlow has no such mode. This is deliberate: a package's version should describe its own changes, and linked groups make versions jump past them. Your options are:

- Use `sameVersionPackages` if you want the packages to always share a version. It also bumps members that had no changes.
- Drop the group if you want independent versions.

### access

**No option, but an edit to make.** VersionFlow does not pass an access flag to the package manager. If your Changesets config has `access: "public"`, set `"publishConfig": { "access": "public" }` in the `package.json` of each public scoped package that lacks it. Your package manager reads it when `publish` runs. Without it, the package manager's own default applies, which can publish a scoped package as restricted.

### baseBranch

**Replaced by the release branches.** There is no single base branch. Each flow names its own `releaseBranch`, or for a prerelease flow its `stableReleaseBranch` and the `releaseBranch` of each stage. Set `releaseBranch` to the old `baseBranch` value for a stable flow. The `changeset` command works out which packages your branch touched by comparing against the nearest release branch in the config. It has no `--since` option.

### updateInternalDependencies

**No option.** VersionFlow always uses one rule, the [dependent bump](/concepts/version-bump-rules#dependent-packages): only a dependency version that leaves the declared range bumps the dependent. This resembles `"minor"` in Changesets more than the default `"patch"`. If you relied on `"patch"` to keep every internal range current, expect fewer range rewrites.

### ignore

**Leave the package out of `include`.** VersionFlow versions a package only when a flow lists it. A package in no flow is never bumped or published. This replaces the permanent use of `ignore`.

There is no option for the temporary use, where changesets for an ignored package wait until you remove it from the list. In VersionFlow, a changeset on the release branch means "release this next time". To hold a package back, hold back its changeset: keep it off the release branch, on the feature branch or in a separate PR, until the release is due. The code can merge without it. A package with no changeset is not released, unless a dependency release forces a [dependent bump](/concepts/version-bump-rules#dependent-packages).

Do not remove the package from `include` to hold it back. Pending changesets that name it then fail validation, so `version` and `validate` fail for the whole flow. Do not mark it `private: true` either. It is still versioned and gets changelog entries, and its dependents can be bumped to depend on a version that is never published.

Changesets `ignore` accepts glob patterns. `include` takes exact package names only.

### privatePackages

**Use `include` and `private: true`.** VersionFlow versions a package when it is in a flow's `include`, whether or not the package is private. A package with `"private": true` is versioned and gets a changelog, and `publish` skips it. This matches Changesets with `privatePackages.version` set to `true`. To version a private package, add it to `include`. To stop versioning it, leave it out.

`privatePackages.tag` maps to the flow's `gitTags`. `publish` tags private packages in a flow by default, which matches `tag: true`. To match `tag: false`, put the private packages in a flow of their own and set `gitTags` to `false` on it. That turns tagging off for every package of that flow, so keep public packages out of it.

If your config has `privatePackages` unset or `version: false`, check that you do not list private packages in `include` unless you want them versioned. Private packages that Changesets skipped will otherwise start getting version bumps.

### bumpVersionsWithWorkspaceProtocolOnly

**No equivalent.** VersionFlow checks ranges with and without the `workspace:` prefix. See [Dependent bumps](/concepts/version-bump-rules#dependent-packages), and [the `workspace:` wildcard exception](/concepts/version-bump-rules#the-workspace-wildcard-exception) for `workspace:*`, `workspace:^` and `workspace:~`.

### snapshot

**Partly mapped.** `publish-snapshot` replaces `changeset version --snapshot` followed by a publish. It takes a different approach, so only the registry and tag carry over.

| Changesets                      | VersionFlow                                                                 |
| ------------------------------- | --------------------------------------------------------------------------- |
| `snapshot.useCalculatedVersion` | No equivalent. The version is always `0.0.0-<UTC timestamp>`.               |
| `snapshot.prereleaseTemplate`   | No equivalent. The suffix is always the timestamp.                          |
| The `--tag` dist-tag            | `snapshot.tag` in the config, or `--tag`. Defaults to `snapshot`.           |
| The registry from `.npmrc`      | `snapshot.registry` in the config, or `--registry`. A registry is required. |

`publish-snapshot` leaves `package.json` files and changesets unchanged, so there is no version commit to discard. See [publish-snapshot](/commands/publish-snapshot) and the [snapshot reference](/reference/config#snapshot).

### changedFilePatterns

**No equivalent.** The `changeset` command suggests every package that has any changed file on your branch. You cannot restrict this to `src/**`. Pick the packages yourself when a suggestion is too broad.

### format

**No equivalent.** VersionFlow does not run Prettier, oxfmt, Deno or dprint on the files it writes. Run your formatter after `versionflow version` and `versionflow changeset`, for example in a lint-staged hook. Remove a leftover `prettier` option too.

### Experimental options

**No equivalent.** `___experimentalUnsafeOptions_WILL_CHANGE_IN_PATCH` has two settings, and neither exists in VersionFlow.

- `updateInternalDependents: "out-of-range"` is the Changesets default, and it describes how VersionFlow already works. There is no `"always"` mode.
- `onlyUpdatePeerDependentsWhenOutOfRange` has no setting. VersionFlow applies the out-of-range rule to peer dependencies, as it does for other dependency fields.

## Pending changesets

A Changesets file maps several packages to several bumps:

```md [.changeset/calm-pens-sing.md]
---
'@acme/button': minor
'@acme/theme': patch
'@acme/docs': patch
---

Add a `loading` state to the button and adjust the theme colors.
```

A VersionFlow changeset has one `bumpType` and one `changelogCategoryLabel` for all its packages, and it lives in a flow folder. So you split each Changesets file along two lines:

1. **By flow.** Put each package in the folder of the flow that includes it.
2. **By bump type.** Make one file for each distinct bump within a flow.

Packages in the same `sameVersionPackages` batch all get the highest bump in the batch, whatever their own changeset says. See [linked packages](/concepts/version-bump-rules#linked-packages).

Here, `@acme/button` is a `minor` and the other two are `patch`. All three are in the `default` flow, so the file becomes two:

```md [.versionflow/default/calm-pens-sing-minor.md]
---
packages:
  - '@acme/button'
bumpType: minor
changelogCategoryLabel: Minor Changes
---

Add a `loading` state to the button and adjust the theme colors.
```

```md [.versionflow/default/calm-pens-sing-patch.md]
---
packages:
  - '@acme/theme'
  - '@acme/docs'
bumpType: patch
changelogCategoryLabel: Patch Changes
---

Add a `loading` state to the button and adjust the theme colors.
```

Follow these rules for every file:

- **Front matter.** `"pkg": bump` lines become a `packages` list and one `bumpType`. Package names stay as they are.
- **Label.** Choose a `changelogCategoryLabel`. `Major Changes`, `Minor Changes` and `Patch Changes` match the Changesets headings. You can use richer labels such as `Features` and `Fixes`. A `changePresets` entry in the config can supply them for later changesets.
- **Message.** The body is the changelog message. Copy it to each split file. If the split halves need different wording, edit them.
- **File name.** Any name ending in `.md` works. Keep a suffix that keeps the files distinct.
- **Empty changesets.** A file with an empty front-matter block has no packages. Delete it, or write a changeset with `excludeFromChangelog: true` if you want the decision to stay visible.
- **README.** Do not copy `.changeset/README.md` into a flow folder.

If you have many files, `versionflow changeset --packages <list> --bump <type> --label <label> --message <text>` writes one correctly. It writes one file per flow. See [`changeset`](/commands/changeset).

Before you commit, run [`versionflow validate`](/commands/validate). It checks every converted file on any branch and names each malformed one. The checks are listed in the [changeset file reference](/reference/changeset-file#validation).

## Prerelease state

VersionFlow has no pre mode. A [prerelease flow](/concepts/release-flows#prerelease-flows) holds named stages, each tied to a branch, so being in a prerelease is a matter of which branch you are on. Changesets v3 stores its state in two places. Both map as follows.

### `.changeset/pre.json`

In v3, `pre.json` holds only two fields:

```json [.changeset/pre.json]
{ "mode": "pre", "tag": "beta" }
```

`mode` is `"pre"` while you are in prerelease mode and `"exit"` once you ran `pre exit` but have not yet run `version`. `tag` is the prerelease tag. Older repos may also have `initialVersions` and `changesets` fields. Changesets v3 removes them on its next `version` or `status` run.

Create a prerelease flow with one stage for the tag:

1. Set `tag` to the `pre.json` value.
2. Set the stage `releaseBranch` to the branch where you ran the prerelease. Changesets keeps no branch in `pre.json`, so you decide this.
3. Set `stableReleaseBranch` to a branch that releases stable versions. It must differ from every stage branch.
4. Move the flow's packages from the old stable flow into this flow's `include`. A package lives in one flow.

```json [.versionflow/config.json]
{
  "releaseFlows": {
    "default": {
      "type": "prerelease",
      "stableReleaseBranch": "main",
      "prereleaseStages": {
        "beta": { "tag": "beta", "releaseBranch": "next" }
      },
      "include": ["@acme/button", "@acme/theme", "@acme/docs"]
    }
  }
}
```

If `mode` is `"exit"`, skip the stage. Use a stable flow, because the next `version` run in Changesets would release the stable version. VersionFlow does the same thing when you run `version` on `stableReleaseBranch`.

### `.changeset/pre/`

This folder holds changesets that a prerelease already consumed. Changesets keeps them for the final stable release. VersionFlow does the same. It keeps changesets in the flow folder until the stable release, and records which ones a stage has released in `.versionflow/<flow>/state.json`.

1. Convert every file in `.changeset/pre/` as described in [Pending changesets](#pending-changesets). Put the results in `.versionflow/<flow>/`.
2. Write `state.json` and list the converted file names under the stage. A file you split gets one entry for each piece.
3. Convert the pending files in `.changeset/` the same way, but do not list them. They are not yet released in this stage.

```json [.versionflow/default/state.json]
{
  "stages": {
    "beta": {
      "releasedChangesets": [
        "calm-pens-sing-minor.md",
        "calm-pens-sing-patch.md"
      ]
    }
  }
}
```

Without this list, the next `version` run would count the already released changesets as new, and bump again. The format is in [Flow state](/concepts/flow-state). This is the one case where you write `state.json` by hand.

### Versions already in prerelease

The `package.json` versions stay as they are, for example `1.1.0-beta.2`. The next `version` run follows the [bump rules](/concepts/version-bump-rules#prerelease-flow). One example per case, each with a `patch` changeset, where the stage's tag is `beta`:

- **Same tag as the stage.** `1.1.0-beta.2` becomes `1.1.0-beta.3`.
- **A different tag.** `1.1.0-alpha.7` becomes `1.1.0-beta.0`.
- **No suffix.** `1.0.0` becomes `1.1.0-beta.0`.
- **On `stableReleaseBranch`.** `1.1.0-beta.3` becomes `1.1.0`. This is how you leave prerelease.

Check the versions with `versionflow status` on each branch before you run `version`.
