---
title: Writing changesets
description: Create changesets with presets and categories, and mark changes that ship nothing.
---

# Writing changesets

Write a changeset for every change that a user of a package should hear about, and for every change that should be visible in the release PR even though it ships nothing. This guide covers the three ways to create one: by hand with flags, from a preset, and as an excluded changeset.

For what a changeset is, see [Changesets](/concepts/changesets). For every flag, see [changeset](/commands/changeset). For every field, see the [changeset file reference](/reference/changeset-file).

The commands below run in a playground built from the `simple` preset. Run `pnpm playground simple` in a VersionFlow checkout, then `cd .playground`. See [Playground](/introduction/playground). The CLI is `./vf` there. In your own repo, use `versionflow`. The preset ships one pending changeset, `a.md`. Delete it first so the output below matches:

```bash
rm .versionflow/stable/a.md
```

## Ask for what you need

Run `./vf changeset` with no flags in a terminal. It asks for the packages, a change preset or a bump type and label, and a message. The packages your branch touched appear in a group at the top of the list.

Each flag you pass answers the matching question. Pass them all and the command asks nothing.

## Use a preset

A change preset bundles a bump type and a changelog label under a name. The playground config defines four: `feature`, `fix`, `breaking` and `internal`. Presets live in `changePresets` in the [config](/reference/config#change-presets).

```bash
./vf changeset --packages @vf/ui --message "Add a Button component" --preset feature
```

```text
Changeset written at .versionflow/stable/dapper-chair-hug-6240.md
```

The file records the preset's values, not the preset's name:

```md
---
bumpType: minor
changelogCategoryLabel: Features
packages:
  - '@vf/ui'
---

Add a Button component
```

Presets keep labels consistent. Every feature lands under "Features" and never under "Feature" or "New". Define the categories your team uses and ask contributors to pick one.

## Choose the bump and label yourself

For a one-off, give both flags:

```bash
./vf changeset --packages @vf/app --message "Fix crash on empty input" --bump patch --label Fixes
```

```text
Changeset written at .versionflow/stable/lazy-swan-walk-6419.md
```

The label becomes a heading in the package's `CHANGELOG.md`. Changes with the same label share a heading.

Pass `--bump` and `--label` together. Without a terminal, leaving one out fails:

```bash
./vf changeset --packages @vf/app --message "Update lint rules" --bump patch
```

```text
error  Encountered 1 problem(s) with the command options:
  1. --label is required when not running interactively
```

A preset cannot be combined with `--bump` or `--label`. A preset name that is not in the config is an error too.

## Exclude a change from the changelog

Some changes ship nothing: a lint rule update, a test fix, a refactor. Record them anyway. The reviewer of the release PR sees every change that went in, and a "every PR needs a changeset" rule stays satisfiable.

Use the `internal` preset, or pass `--exclude-from-changelog`:

```bash
./vf changeset --packages @vf/app --message "Update lint rules" --preset internal
```

```text
Changeset written at .versionflow/stable/bright-goose-explore-6598.md
```

An excluded changeset has no bump type and no label. It causes no version bump and no changelog entry.

## See the effect

`status` shows what the three changesets would do:

```bash
./vf status
```

```text
Release preview — nothing has been written. Run "versionflow version" to apply it.

stable (stable)
  Packages
    @vf/app  1.0.0 → 1.0.1
    @vf/ui  1.0.0 → 1.1.0
  Changesets
    Update lint rules  bright-goose-explore-6598.md (no release)
    Add a Button component  dapper-chair-hug-6240.md
    Fix crash on empty input  lazy-swan-walk-6419.md
  Removed changesets
    bright-goose-explore-6598.md
    dapper-chair-hug-6240.md
    lazy-swan-walk-6419.md
```

The excluded changeset is marked `(no release)`. It is consumed together with the others. See [Previewing a release](/guides/previewing-a-release) for more on `status`.

## Tips

- Write the message for the reader of the changelog. It becomes the entry text.
- Name every package the change affects. A package that depends on a released package is bumped for you. See [Dependent bumps](/concepts/version-bump-rules#dependent-packages).
- When a change touches packages from several flows, the command writes one file per flow.
- You can write the files by hand. The format is in the [changeset file reference](/reference/changeset-file).
