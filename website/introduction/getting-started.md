---
title: Getting started
description: Install VersionFlow, create a config, write a changeset, preview a release and publish.
---

# Getting started

This page takes a pnpm workspace with two packages from no configuration to a published release. The output below comes from a real run in the [playground](/introduction/playground). New to VersionFlow? Read [What is VersionFlow?](/introduction/what-is-versionflow) first.

::: tip Coming from Changesets?
[Migrating from Changesets](/migrating-from-changesets) maps your config, pending changesets and prerelease state to VersionFlow.
:::

::: tip Prefer to let an agent do it?
[Setup with an agent](/introduction/setup-with-an-agent) has a prompt to paste into your coding agent. It writes the config and checks it for you.
:::

## Install

::: code-group

```bash [pnpm]
pnpm add -D -w @versionflow/cli
```

```bash [npm]
npm install -D @versionflow/cli
```

:::

Run the CLI with `pnpm exec versionflow` or `npx @versionflow/cli`. The examples below write `versionflow` for short.

::: info Run from the repository root
Run `versionflow` from the repository root, the directory that contains `.versionflow/`. Every command reads the config, finds packages and runs git relative to the current directory. Running from a subdirectory is not supported.
:::

## Create the config

```bash
versionflow init --yes --release-branch main
```

```text
Configuration file written at .versionflow/config.json. It can be edited manually at any time.
Prerelease flows, change presets and linked versions can be added by editing the config file.
```

`init --yes` writes one stable release flow named `default`. It includes every workspace package and releases from the branch you pass with `--release-branch`. The `$schema` line gives your editor completion and inline errors for the file. In place of `<version>` it has your installed version:

```json
{
  "$schema": "https://unpkg.com/@versionflow/config@<version>/schema.json",
  "releaseFlows": {
    "default": {
      "type": "stable",
      "releaseBranch": "main",
      "include": ["@vf/app", "@vf/ui"]
    }
  }
}
```

Run `init` without `--yes` in a terminal to answer questions instead. See [Config](/reference/config) for every option and [Release flows](/concepts/release-flows) for how flows work.

## Write a changeset

A changeset describes one change and says which packages it touches and how big it is. Pass everything as flags:

```bash
versionflow changeset --packages @vf/ui --message 'Add a dark theme' --bump minor --label Features
```

```text
Changeset written at .versionflow/default/light-ferret-whimper-4822.md
```

Commit the file with your code. See [changeset](/commands/changeset) and [Changeset file](/reference/changeset-file).

## Preview the release

```bash
versionflow status
```

```text
Release preview — nothing has been written. Run "versionflow version" to apply it.

default (stable)
  Packages
    @vf/ui  1.0.0 → 1.1.0
  Changesets
    Add a dark theme  light-ferret-whimper-4822.md
  Removed changesets
    light-ferret-whimper-4822.md
```

`@vf/app` stays at `1.0.0`. It depends on `@vf/ui` with `^1.0.0`, and `1.1.0` still satisfies that range. When a new version falls outside a dependent's range, VersionFlow adds a patch bump for the dependent.

## Apply the release

Run this on the release branch:

```bash
versionflow version
```

```text
default (stable)
  Packages
    @vf/ui  1.0.0 → 1.1.0
  Changesets
    Add a dark theme  light-ferret-whimper-4822.md
  Removed changesets
    light-ferret-whimper-4822.md
```

`version` updates `package.json` and `CHANGELOG.md`, and removes the released changeset. The changelog now reads:

```md
# @vf/ui

## 1.1.0

### Features

- Add a dark theme
```

Commit the result. See [version](/commands/version).

## Publish

```bash
versionflow publish --yes
```

```text
Registry: http://127.0.0.1:4873/

default
  To publish
    @vf/ui  1.1.0  (latest)
    @vf/app  1.0.0  (latest)

+ @vf/ui@1.1.0
+ @vf/app@1.0.0
default
    ✓ @vf/ui  1.1.0  (latest)
    ✓ @vf/app  1.0.0  (latest)
Git tags
  ✓ @vf/ui@1.1.0  created
  ✓ @vf/app@1.0.0  created
```

npm prints its own tarball details between these lines; they are left out here. The git tags are local. Push them yourself. See [Git tags](/concepts/publishing#git-tags). `publish` skips versions that are already on the registry, so running it again is safe. Add `--dry-run` to see the plan first. See [publish](/commands/publish).

## Next steps

- Try prerelease flows and the other commands in the [playground](/introduction/playground).
