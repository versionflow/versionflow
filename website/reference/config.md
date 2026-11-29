---
title: Config
description: Every field of .versionflow/config.json, with its type, whether it is required, and the validation rules.
---

# Config

VersionFlow reads its configuration from `.versionflow/config.json`. Every command validates the file first and exits with a list of problems when it is invalid. Unknown properties are rejected at every level.

```json [.versionflow/config.json]
{
  "$schema": "https://unpkg.com/@versionflow/config@<version>/schema.json",
  "releaseFlows": {
    "sdk": {
      "type": "stable",
      "releaseBranch": "main",
      "include": ["@acme/sdk"]
    }
  }
}
```

## Top level

| Field           | Type                       | Required | Description                                                                                                                                 |
| --------------- | -------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `$schema`       | string                     | No       | The JSON Schema for editor support. See [JSON Schema](#json-schema). Ignored otherwise.                                                     |
| `releaseFlows`  | object of flow name → flow | Yes      | The release flows. Needs at least one entry. The key is the flow name: letters, digits, "-", "\_" and ".", starting with a letter or digit. |
| `changePresets` | object of name → preset    | No       | Named presets the `changeset` command can apply. See [change presets](#change-presets).                                                     |
| `snapshot`      | object                     | No       | Defaults for `publish-snapshot`. See [snapshot](#snapshot).                                                                                 |

## Release flows

Each flow has a `type` of `stable` or `prerelease`. Any other value is invalid. See [Release flows](/concepts/release-flows) for how the two types behave.

### Stable flow

| Field                 | Type              | Required | Description                                                                                                                                  |
| --------------------- | ----------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`                | `"stable"`        | Yes      | Selects the stable flow.                                                                                                                     |
| `releaseBranch`       | string            | Yes      | The branch this flow releases from. Must not be empty.                                                                                       |
| `distTag`             | string            | No       | The dist-tag `publish` uses. Defaults to `latest`. See [distTag](#disttag).                                                                  |
| `include`             | array of strings  | Yes      | Package names that belong to the flow. Needs at least one.                                                                                   |
| `sameVersionPackages` | array of string[] | No       | Batches of packages that always share a version. See [Same-version packages](#same-version-packages).                                        |
| `gitTags`             | boolean           | No       | Whether `publish` creates a local git tag `<package name>@<version>` for the flow's packages. Defaults to `true`. See [Git tags](#git-tags). |

### distTag

`distTag` sets the npm dist-tag a stable flow publishes under. Leave it unset on the branch that releases your current line, so it publishes under `latest`. Set it on a maintenance branch, so an older line does not move `latest`. See [Backporting](/guides/backporting).

The value must be a tag npm accepts:

- It must not be empty.
- It must not be a valid SemVer range. npm refuses `1`, `1.x`, `v1` and `v1.2.3` as tags, because `npm install pkg@v1` would read them as a version range. Use a name such as `v1-lts` or `latest-1`.
- It must stay the same when URL-encoded: no spaces, `/`, `?`, `@` or similar characters.

Prerelease flows have no `distTag`. Each stage publishes under its `tag`, and the stable release publishes under `latest`.

### Prerelease flow

| Field                 | Type                         | Required | Description                                                                                                                                  |
| --------------------- | ---------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`                | `"prerelease"`               | Yes      | Selects the prerelease flow.                                                                                                                 |
| `stableReleaseBranch` | string                       | Yes      | The branch that releases the stable version. Must not be empty.                                                                              |
| `prereleaseStages`    | object of stage name → stage | Yes      | The named stages. The key is the stage name. It can be an empty object. `stable` and `__proto__` are reserved.                               |
| `include`             | array of strings             | Yes      | Package names that belong to the flow. Needs at least one.                                                                                   |
| `sameVersionPackages` | array of string[]            | No       | Batches of packages that always share a version. See [Same-version packages](#same-version-packages).                                        |
| `gitTags`             | boolean                      | No       | Whether `publish` creates a local git tag `<package name>@<version>` for the flow's packages. Defaults to `true`. See [Git tags](#git-tags). |

### Prerelease stage

| Field           | Type   | Required | Description                                                                                                                                                                                                                           |
| --------------- | ------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tag`           | string | Yes      | The prerelease suffix, for example `next` in `1.2.0-next.0`, and the dist-tag the stage publishes under. Follows the same rules as [distTag](#disttag), and must also be a SemVer prerelease identifier. See [Stage tag](#stage-tag). |
| `releaseBranch` | string | Yes      | The branch this stage releases from. Must not be empty.                                                                                                                                                                               |

### Stage tag

A stage `tag` is the dist-tag the stage publishes under, so it follows the [distTag](#disttag) rules. It is also the prerelease identifier in the stage's versions, so it must be valid there too:

- It may contain only letters, digits, `-` and `.`. `next_1` and `next~` are rejected.
- A part between dots must not be empty, and a numeric part must not have a leading zero. `beta.01` and `next.` are rejected.

### Same-version packages

`sameVersionPackages` is an array of batches. Each batch is an array of package names with at least 2 items. Every package in a batch must also be in the flow's `include`, and a package can appear in one batch only. See [Linked packages](/concepts/version-bump-rules#linked-packages) for the bump rules.

### Git tags

`gitTags` defaults to `true`: `publish` creates a local git tag for each package of the flow. Set it to `false` to create no tags for the flow:

```json [.versionflow/config.json]
{
  "releaseFlows": {
    "apps": {
      "type": "stable",
      "releaseBranch": "main",
      "include": ["@acme/web-app"],
      "gitTags": false
    }
  }
}
```

See [Git tags](/concepts/publishing#git-tags) for which packages get a tag.

## Change presets

`changePresets` maps a preset name to a preset. The name `__proto__` is reserved. The `changeset` command offers these presets so you do not retype the bump type and label. A preset follows the same [two shapes](/reference/changeset-file#the-two-valid-shapes) as a changeset file: a bump type with a label, or `excludeFromChangelog: true` and neither.

| Field                    | Type                            | Required                                | Description                                                            |
| ------------------------ | ------------------------------- | --------------------------------------- | ---------------------------------------------------------------------- |
| `description`            | string                          | Yes                                     | Text shown when you pick the preset.                                   |
| `bumpType`               | `"patch"`, `"minor"`, `"major"` | Unless `excludeFromChangelog` is `true` | The bump the preset applies. Must be unset when excluded.              |
| `changelogCategoryLabel` | string                          | Unless `excludeFromChangelog` is `true` | The changelog heading. Must not be empty. Must be unset when excluded. |
| `excludeFromChangelog`   | boolean                         | No                                      | When `true`, the change causes no bump and no changelog entry.         |

## Snapshot

| Field      | Type   | Required | Description                                                                                                                                  |
| ---------- | ------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `registry` | URL    | No       | The registry `publish-snapshot` publishes to. Must be an `http` or `https` URL.                                                              |
| `tag`      | string | No       | The dist-tag for snapshots. Must not be empty after trimming, must be a valid npm dist-tag and must not be `latest`. Defaults to `snapshot`. |

Flags on `publish-snapshot` override both values. See [publish-snapshot](/commands/publish-snapshot).

## JSON Schema

`@versionflow/config` ships a JSON Schema for this file, generated from the same schema the CLI validates with. Point `$schema` at it to get completion, field descriptions and inline errors in your editor:

```json [.versionflow/config.json]
{
  "$schema": "https://unpkg.com/@versionflow/config@<version>/schema.json"
}
```

Replace `<version>` with your installed version, so the schema matches what your CLI accepts. [`init`](/commands/init) writes this line for you. The schema is also served unversioned, for the latest release, at [`https://versionflow.github.io/versionflow/schema/config.json`](https://versionflow.github.io/versionflow/schema/config.json).

VS Code, JetBrains IDEs and other editors with JSON Schema support read `$schema` without further setup. To map the schema without the key, in VS Code add this to `.vscode/settings.json`:

```json [.vscode/settings.json]
{
  "json.schemas": [
    {
      "fileMatch": [".versionflow/config.json"],
      "url": "https://unpkg.com/@versionflow/config@<version>/schema.json"
    }
  ]
}
```

The schema covers field names, types and required fields, the flow `type` choice, the preset rule for `excludeFromChangelog`, the reserved stage and preset names and the need for at least one release flow. It cannot express the checks that compare values across fields, such as two stages sharing a branch or a package in more than one flow. VersionFlow still runs every check in [Validation](#validation) on each command.

## Validation

Validation runs in two steps. The schema check runs first. The cross-flow checks run only when the schema check finds nothing. A problem names the path of the field it concerns. A problem with the top level of the file, such as an unknown top-level key, has no path.

### Schema checks

| Message                                                                                                              | Raised when                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `Property is required`                                                                                               | A required field is missing or `null`. A missing flow `type` is reported as an invalid release flow type instead. |
| `"<key>" must be <type>, not <type>`                                                                                 | A value has the wrong type, such as a string where an array belongs.                                              |
| `Unknown key "<key>"`                                                                                                | A property that the schema does not define.                                                                       |
| `Flow name must contain only letters, digits, "-", "_" and ".", and must start with a letter or digit`               | A flow name has another character or starts with one of `-`, `_` and `.`.                                         |
| `Must not be a valid SemVer range — npm refuses tags like "v1" or "1.x". Use a name such as "v1-lts" or "latest-1"`  | A `distTag`, stage `tag` or snapshot `tag` is a SemVer range.                                                     |
| `Must be a valid npm dist-tag: letters, digits and URL-safe characters such as "-", "_" and "." only`                | A `distTag`, stage `tag` or snapshot `tag` changes when URL-encoded.                                              |
| `Must be a valid SemVer prerelease identifier: letters, digits, "-" and "." only, and no number with a leading zero` | A stage `tag` is not a valid prerelease identifier.                                                               |
| `Must not be "latest" for a snapshot release`                                                                        | The snapshot `tag` is `latest`.                                                                                   |
| `At least one release flow must be defined`                                                                          | `releaseFlows` is empty.                                                                                          |
| `Invalid release flow type. Expected one of: "prerelease", "stable"`                                                 | A flow's `type` is anything else.                                                                                 |
| `At least one package must be specified for a release flow`                                                          | A flow's `include` is empty.                                                                                      |
| `The array of packages that share a version should contain at least 2 items`                                         | A `sameVersionPackages` batch has fewer than 2 packages.                                                          |
| `"stable" is a reserved name and cannot be used for prerelease stage name`                                           | A prerelease stage is named `stable`.                                                                             |
| `"__proto__" is a reserved name and cannot be used for prerelease stage name`                                        | A prerelease stage is named `__proto__`.                                                                          |
| `"__proto__" is a reserved name and cannot be used for change preset name`                                           | A change preset is named `__proto__`.                                                                             |
| `Multiple release stages in the same flow cannot use the same branch`                                                | Two stages, or a stage and `stableReleaseBranch`, share a branch.                                                 |
| `Must be one of the following: "patch", "minor", "major"`                                                            | A preset's `bumpType` is anything else.                                                                           |
| `Must not be an empty string`                                                                                        | A preset's `changelogCategoryLabel`, a `distTag` or a `tag` is `""`.                                              |
| `Must not be set if "excludeFromChangelog" is "true"`                                                                | An excluded preset sets `bumpType` or `changelogCategoryLabel`.                                                   |
| `Property is required if "excludeFromChangelog" is not "true"`                                                       | A preset omits `bumpType` or `changelogCategoryLabel` and is not excluded.                                        |

Zod's own messages cover the rest, such as an empty `releaseBranch` or a `registry` that is not an `http` or `https` URL.

### Cross-flow checks

| Message                                                                      | Raised when                                                           |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `Package "<name>" must not be included in multiple release flows: "<flows>"` | A package is in more than one `include`, or twice in the same one.    |
| `Package "<name>" must be included in the release flow`                      | A `sameVersionPackages` package is missing from the flow's `include`. |
| `Package "<name>" must not occur in multiple batches`                        | A package appears in more than one `sameVersionPackages` batch.       |

`status`, `version`, `publish` and `validate` also check that every package a flow's `include` names is in the workspace, and report each one that is not as `Package "<name>" does not exist in the workspace.` at `releaseFlows.<flow>.include.<index>`; `validate` checks every flow, the other three only the flows they run.

Other files fail with their own messages. `Configuration file not found at .versionflow/config.json` appears when the file is missing, together with a suggestion to run `versionflow init`. `Config file is not a valid JSON: <reason>` appears when it does not parse.
