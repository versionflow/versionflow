---
title: What is VersionFlow?
description: What VersionFlow does, how a release works, and when it fits a monorepo better than other tools.
---

# What is VersionFlow?

VersionFlow is a CLI that versions and releases the packages in a JavaScript monorepo. It decides each package's next version, writes the changelogs and publishes to npm, from short notes you write as you work.

## The problem

In a monorepo with many packages, every release raises the same questions. Which packages changed? Is each change a patch, a minor or a major? Which other packages depend on them and need a bump too? What goes in each changelog? Answering these by hand at release time is slow, and it is easy to miss a package or a breaking change.

Some repositories have a harder version of this. Different packages ship on different schedules: a stable SDK released from `main`, a design system with its own cadence, an app in a `beta` channel that becomes stable later. Each of these is its own release line, with its own branches and npm dist-tags.

## How it works

VersionFlow follows the idea [Changesets](https://changesets.dev) introduced: record the release intent when you make the change, not when you release.

1. **Write a changeset.** With your code change, run `versionflow changeset`. It asks which packages the change touches, how big it is, and what to say in the changelog, then writes a small markdown file. You commit it with the code.
2. **Preview.** `versionflow status` shows the versions and changelog entries the next release would produce. It writes nothing.
3. **Version.** On the release branch, `versionflow version` bumps `package.json` versions, updates dependents, writes `CHANGELOG.md` entries and removes the changesets it released.
4. **Publish.** `versionflow publish` publishes the new versions to npm, in dependency order, with the right dist-tag.

Read [Changesets](/concepts/changesets) for the file format and how bumps are combined.

## What makes it different

**Several release flows in one repository.** A [release flow](/concepts/release-flows) is a group of packages and the branches they release from. Each flow has its own changesets and versions, and flows on the same branch release together, so one repository can hold several release lines side by side.

**Prereleases tied to branches.** A prerelease flow has named stages, such as `next` and `beta`. Each stage releases from its own branch with its own dist-tag. Which stage a release belongs to follows from the branch you run on, so moving a change from `next` to `beta` to stable means merging it forward. Only the packages in that flow take part. See [Prerelease channel](/guides/prerelease-channel).

**Changelog categories you choose.** Each changeset carries a category label, such as `Features` or `Fixes`, and the changelog groups entries by it. [Change presets](/reference/config#change-presets) pair a label with a bump type.

## Is it a fit?

VersionFlow is new. If your repository has one release line, [Changesets](https://changesets.dev) is mature, has more integrations and is likely the better choice. [VersionFlow vs Changesets](/vs-changesets) covers when to use which, and lists other tools.

## Next steps

- [Getting started](/introduction/getting-started) takes a two-package workspace from no config to a published release.
- [Migrating from Changesets](/migrating-from-changesets) maps an existing Changesets setup to VersionFlow.
- [Setup with an agent](/introduction/setup-with-an-agent) lets a coding agent write the config for you.
- The [playground](/introduction/playground) builds a throwaway monorepo to try commands in.
