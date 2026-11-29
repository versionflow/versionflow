---
title: Changeset file
description: The location, format, and front-matter fields of a changeset file, with an example of each valid shape.
---

# Changeset file

A changeset is a markdown file with a YAML front-matter block. The text after the front matter is the changelog message.

## Location and name

Changesets live in `.versionflow/<flow>/`, one directory per release flow. The `changeset` command names each file `<id>.md`. The id is three words followed by the last four digits of a timestamp, as in `calm-otter-sing-0684`. When a change touches packages from several flows, the command writes one file per flow, all with the same name. Each file lists only the packages of its own flow.

You can also create the files by hand. The name is free, as long as it ends in `.md`.

## Format

```md
---
<front matter>
---

<changelog message>
```

The file needs a `---` block. A file without one fails with `Invalid changeset file format. Expected a markdown file with a YAML front matter`. A block that is not valid YAML fails with `Failed to parse changeset front matter: <reason>`.

## Front matter

| Field                    | Type                         | Required                                | Description                                                                                 |
| ------------------------ | ---------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------- |
| `packages`               | array of strings             | Yes                                     | The packages the change affects. Needs at least one.                                        |
| `bumpType`               | `patch`, `minor`, or `major` | Unless `excludeFromChangelog` is `true` | The version bump. Must be unset when the changeset is excluded.                             |
| `changelogCategoryLabel` | string                       | Unless `excludeFromChangelog` is `true` | The changelog heading the entry goes under. Must not be empty. Must be unset when excluded. |
| `excludeFromChangelog`   | boolean                      | No                                      | When `true`, the changeset causes no version bump and no changelog entry.                   |

Unknown properties are rejected.

## The two valid shapes

A changeset is one of two shapes. Set `bumpType` and `changelogCategoryLabel` together, or set `excludeFromChangelog: true` and neither.

### A release changeset

```md [.versionflow/sdk/brave-lion-dance-0684.md]
---
packages:
  - '@acme/sdk'
bumpType: minor
changelogCategoryLabel: Features
---

Add a `retry` option to the client.
```

### An excluded changeset

```md [.versionflow/sdk/quiet-owl-sleep-4127.md]
---
packages:
  - '@acme/sdk'
excludeFromChangelog: true
---

Refactor the request pipeline. No user-facing change.
```

## Validation

| Message                                                                             | Raised when                                                                                        |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `Property is required`                                                              | `packages` is missing.                                                                             |
| `Must be a non-empty array of package names`                                        | `packages` is empty.                                                                               |
| `Must be one of the following: "patch", "minor", "major"`                           | `bumpType` is anything else.                                                                       |
| `Must not be an empty string`                                                       | `changelogCategoryLabel` is `""`.                                                                  |
| `Must not be set if "excludeFromChangelog" is "true"`                               | An excluded changeset sets `bumpType` or `changelogCategoryLabel`.                                 |
| `Property is required if "excludeFromChangelog" is not "true"`                      | A changeset that is not excluded omits `bumpType` or `changelogCategoryLabel`.                     |
| `Package "<name>" does not exist in the workspace.`                                 | A name in `packages` is not a workspace package.                                                   |
| `Package "<name>" is not included in "<flow>" release flow config "include" array.` | A name in `packages` is a workspace package but not in the `include` list of the changeset's flow. |

[`versionflow validate`](/commands/validate) runs these checks on every changeset, on any branch.

For how a changeset turns into a bump, see [Version bump rules](/concepts/version-bump-rules). For writing good ones, see [Writing changesets](/guides/writing-changesets).
