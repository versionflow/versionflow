---
title: VersionFlow vs Changesets
description: When to use VersionFlow, and when Changesets or another release tool is the better choice.
---

# VersionFlow vs Changesets

VersionFlow was heavily inspired by [Changesets](https://changesets.dev). It is not meant to replace Changesets, and for many repositories Changesets is the better choice.
VersionFlow builds on the same idea but it's main focus is repositories with multiple separate release flows and management of prereleases.

## When not to use VersionFlow

### Use Changesets

[Changesets](https://changesets.dev) is mature and battle tested. It has more integrations and community tooling. Changesets also offers more features overall and is in some ways more flexible. See the [option-by-option mapping](/migrating-from-changesets#config-json-option-by-option) if you're in doubt.

### Explore other tools

There is a variety of tools that can help with releases and versioning. For example, [semantic-release](https://semantic-release.org) and some others use commit messages for versioning.
And building your own tool has never been easier. Feel free to explore before landing on a decision.

## When VersionFlow fits

VersionFlow might be a good fit if you want one or more of the following:

- **Several release flows in one repository.** A [release flow](/concepts/release-flows) groups packages and ties them to their release branches. Changesets uses one config for the whole repository.
- **A more flexible prerelease management.** In Changesets either all packages participate in the prerelease mode or none do. In VersionFlow, you choose which packages belong to [prerelease flows](/concepts/release-flows#prerelease-flows) and you can have multiple flows.
- **A more seamless prerelease flow.** Changesets require you to manually manage transitions between various release stages which gets complicated quickly if you have to manage multiple release stages on multiple branches. In Versionflow each release stage has a specific branch from which it's published. You only manage which code is in each branch.
- **Customizable changelog categories.** Each changeset carries a category label, such as `Features` or `Fixes`. [Change presets](/reference/config#change-presets) pair a label with a bump type. Changesets groups entries by bump type only.

## Feature comparison

This table compares Changesets v3 with VersionFlow.

| Area                    | Changesets                                                                                  | VersionFlow                                                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Maturity                | Mature and widely used                                                                      | New                                                                                                                                                         |
| Release processes       | One config for all packages                                                                 | Any number of [release flows](/concepts/release-flows), each with its own packages                                                                          |
| Prereleases             | One prerelease mode for every package, one tag at a time                                    | [Prerelease flows](/concepts/release-flows#prerelease-flows) with named stages, each on its own branch and dist-tag                                         |
| Bumps in one changeset  | A bump type per package                                                                     | One bump type per file. See the [changeset file](/reference/changeset-file)                                                                                 |
| Changelog headings      | By bump type                                                                                | Your own [category labels](/guides/writing-changesets)                                                                                                      |
| Changelog format        | Pluggable generators, including commit, PR and author links                                 | One fixed format, no plugins                                                                                                                                |
| Packages on one version | `fixed`                                                                                     | [`sameVersionPackages`](/guides/same-version-packages)                                                                                                      |
| Linked packages         | `linked`                                                                                    | No equivalent                                                                                                                                               |
| Dependent bumps         | Configurable with `updateInternalDependencies`                                              | One out-of-range rule, not configurable. See [Dependent bumps](/concepts/version-bump-rules#dependent-packages)                                             |
| Private packages        | `privatePackages` option                                                                    | Versioned when listed in a flow, skipped by `publish`. See [Private packages](/guides/private-packages)                                                     |
| Snapshot releases       | `version --snapshot`, then `publish`                                                        | one [`publish-snapshot`](/guides/snapshot-releases), leaves the repository unchanged                                                                        |
| Older release lines     | `publish --tag` by hand                                                                     | A maintenance branch whose config sets `distTag`. See [Backporting](/guides/backporting)                                                                    |
| Re-running publish      | Skips versions already on the registry                                                      | Skips versions already on the registry. See [Publishing](/concepts/publishing)                                                                              |
| Git tags                | `publish` tags `<name>@<version>` locally. Private packages only with `privatePackages.tag` | `publish` tags `<name>@<version>` locally. Private packages too, by default. Opt out per flow with `gitTags`. See [Git tags](/concepts/publishing#git-tags) |
| Missing-changeset check | `status --since <branch>`                                                                   | None built-in                                                                                                                                               |
| Publish options         | `--otp`, `access` in config                                                                 | None. Use `publishConfig` and your package manager's own config                                                                                             |
| Commit and formatting   | `commit` and `format` options                                                               | No automatic commits                                                                                                                                        |
| Agent setup             | No official skills                                                                          | [Prompts, two skills and `llms-full.txt`](/introduction/setup-with-an-agent)                                                                                |
