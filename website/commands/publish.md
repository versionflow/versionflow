---
title: publish
description: Publish the package versions in package.json to the registry, skipping versions already published.
---

# publish

## What it does

`publish` publishes the versions currently in `package.json` for every public package in the selected flows. It detects your package manager (npm, pnpm or Yarn), asks the registry which versions exist, and skips versions already there. Re-running it is safe. Private packages are never published.

After publishing, it creates a local git tag `<package name>@<version>` for each package. It never pushes the tags. Set `gitTags` to `false` on a flow to create none for it. See [Git tags](/concepts/publishing#git-tags).

The dist-tag comes from the flow and the current branch: a stable flow's `distTag`, else `latest`, or a prerelease stage's `tag`. See [Publishing](/concepts/publishing#dist-tags).

`publish` refuses to move `latest` to a lower version than the registry's. It checks every package before it publishes any, and lists every offending package in one error. See [The `latest` guard](/concepts/publishing#the-latest-guard).

A package that has never been published gets `latest` on its first publish, whatever its tag. `publish` warns about each such package that goes out under another tag, and publishes it anyway. See [A first publish also sets `latest`](/concepts/publishing#a-first-publish-also-sets-latest).

Authentication is left to the package manager. See [Prerequisites](/concepts/publishing#prerequisites) and, for trusted publishing, [Releasing from CI](/guides/releasing-from-ci#publishing-with-trusted-publishing-oidc).

## Usage

```bash
versionflow publish [options]
```

## Options

| Flag                   | Argument  | Default   | Description                                                                                       |
| ---------------------- | --------- | --------- | ------------------------------------------------------------------------------------------------- |
| `-f, --flows <flows>`  | `<flows>` | all flows | Comma separated list of flows to publish. By default publishes packages from all release flows.   |
| `--dry-run`            |           | off       | Print the publish plan and the git tags it would create, then exit without publishing or tagging. |
| `--yes`                |           | off       | Skip the confirmation prompt.                                                                     |
| `--report-file <path>` | `<path>`  | none      | Write a JSON report of the run to this file.                                                      |
| `--no-interactive`     |           | off       | Never prompt, even in a terminal. On when `CI` is set.                                            |
| `-h, --help`           |           |           | Display help for the command.                                                                     |
| `-v, --version`        |           |           | Print the CLI version.                                                                            |

`--dry-run` still asks the registry which versions exist, so the registry must be reachable. It also lists the git tags it would create, and creates none.

## When prompts are off

[Without a terminal](/reference/exit-codes#without-a-terminal) says when prompts are off.

Pass `--yes`, unless you pass `--dry-run`. Without it the command cannot ask for confirmation, so it exits with an error before it reads git or the registry. It publishes nothing and writes no report file in that case. Use `--report-file` to get a result that scripts can read.

```text
error  Encountered 1 problem(s) with the command options:
  1. --yes is required when not running interactively
```

## Exit status

| Code | Meaning                                                                                                                                                                                                                                       |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | All packages were published and tagged, or there was nothing to publish, or the dry run finished, or you answered "no" at the confirmation prompt. A tag conflict is only a warning.                                                          |
| 1    | Any failure: invalid config, a missing `--yes` when prompts are off, unknown flow, wrong branch, an unreachable registry, the `latest` guard, at least one package that failed to publish, or at least one git tag that could not be created. |
| 130  | You pressed Ctrl-C at the confirmation prompt. Nothing was published and no report file is written.                                                                                                                                           |

When a git tag cannot be created after its package was published, the report file is still written. Fix the cause and run `publish` again. The published versions are skipped and the missing tags are created.

See [Exit codes](/reference/exit-codes) for the scheme every command follows.

## Report file

`--report-file` writes one JSON document. The file is written for every run that reaches a plan, including a failed publish and a dry run. It is not written when the run fails earlier, for example because the registry is unreachable or the `latest` guard stopped it, or when you press Ctrl-C at the confirmation prompt. Additions to the report are non-breaking. Renames and removals are breaking.

| Field                      | Type    | Description                                                                                                                                           |
| -------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dryRun`                   | boolean | Whether this was a dry run.                                                                                                                           |
| `cancelled`                | boolean | Whether you declined at the confirmation prompt.                                                                                                      |
| `branch`                   | string  | The current git branch.                                                                                                                               |
| `success`                  | boolean | Whether the run finished without a failed or skipped package or a failed git tag. `false` when you declined at the prompt, although that run exits 0. |
| `packages[].name`          | string  | Package name.                                                                                                                                         |
| `packages[].flow`          | string  | The flow that includes the package.                                                                                                                   |
| `packages[].version`       | string  | The version.                                                                                                                                          |
| `packages[].tag`           | string  | The dist-tag. Omitted when `outcome` is `alreadyPublished`.                                                                                           |
| `packages[].registry`      | string  | The registry. Omitted when `outcome` is `alreadyPublished`.                                                                                           |
| `packages[].outcome`       | string  | One of `published`, `failed`, `skipped`, `pending`, `alreadyPublished`.                                                                               |
| `packages[].error`         | string  | The error message. Present only when `outcome` is `failed`.                                                                                           |
| `gitTags[].name`           | string  | The tag name, `<package name>@<version>`.                                                                                                             |
| `gitTags[].package`        | string  | Package name.                                                                                                                                         |
| `gitTags[].flow`           | string  | The flow that includes the package.                                                                                                                   |
| `gitTags[].version`        | string  | The version.                                                                                                                                          |
| `gitTags[].commit`         | string  | The commit the run tags, `HEAD` when tagging started.                                                                                                 |
| `gitTags[].outcome`        | string  | One of `created`, `pending`, `alreadyExists`, `conflict`, `failed`.                                                                                   |
| `gitTags[].existingCommit` | string  | The commit the existing tag points at. Present only when `outcome` is `alreadyExists` or `conflict`.                                                  |
| `gitTags[].error`          | string  | The error message. Present only when `outcome` is `failed`.                                                                                           |

A dry run reports `pending` for packages it would publish and for tags it would create.

`gitTags` is empty when no tag applies, for example when every flow has `gitTags: false`, or when you declined at the prompt. To push exactly the tags a run created, see [Pushing git tags](/guides/releasing-from-ci#pushing-git-tags).

## Examples

Show the plan without publishing. Run it on the `release/next` branch:

```bash
versionflow publish --dry-run
```

In the output, `main` is the name of the flow, not a branch.

```text
Registry: http://127.0.0.1:4873/

main
  To publish
    @vf/widget  1.2.0-next.0  (next)

Dry run: no packages were published.
Git tags (dry run, none created)
  + @vf/widget@1.2.0-next.0  would be created
```

Publish and write a report:

```bash
versionflow publish --yes --report-file report.json
```

```text
Registry: http://127.0.0.1:4873/

main
  To publish
    @vf/widget  1.2.0-next.0  (next)

npm notice
npm notice 📦  @vf/widget@1.2.0-next.0
npm notice Tarball Contents
npm notice 172B CHANGELOG.md
npm notice 104B package.json
npm notice Tarball Details
npm notice name: @vf/widget
npm notice version: 1.2.0-next.0
npm notice filename: vf-widget-1.2.0-next.0.tgz
npm notice package size: 317 B
npm notice unpacked size: 276 B
npm notice shasum: d82fc333ee4f8d8ac17364b1109f4c9dbe17d56f
npm notice integrity: sha512-AUc/nSlEJ1Fdh[...]woZat/hDExMng==
npm notice total files: 2
npm notice
npm notice Publishing to http://127.0.0.1:4873/ with tag next and public access
+ @vf/widget@1.2.0-next.0
main
    ✓ @vf/widget  1.2.0-next.0  (next)

Git tags
  ✓ @vf/widget@1.2.0-next.0  created
```

```json
{
  "dryRun": false,
  "cancelled": false,
  "branch": "release/next",
  "success": true,
  "packages": [
    {
      "name": "@vf/widget",
      "flow": "main",
      "version": "1.2.0-next.0",
      "tag": "next",
      "registry": "http://127.0.0.1:4873/",
      "outcome": "published"
    }
  ],
  "gitTags": [
    {
      "name": "@vf/widget@1.2.0-next.0",
      "package": "@vf/widget",
      "flow": "main",
      "version": "1.2.0-next.0",
      "commit": "3f1c2a9e8b7d6c5f4e3d2c1b0a9f8e7d6c5b4a39",
      "outcome": "created"
    }
  ]
}
```

Run it again. The version is on the registry and the tag exists, so nothing happens:

```text
main
  Already published
    @vf/widget  1.2.0-next.0

Nothing to publish — all package versions are already published.
Git tags
  • @vf/widget@1.2.0-next.0  already exists
```

## See also

- [Publishing](/concepts/publishing) for dist-tags, the `latest` guard, git tags and package manager detection.
- [Backporting](/guides/backporting) for releasing an older line under its own dist-tag.
- [publish-snapshot](/commands/publish-snapshot) for throwaway test versions.
- [version](/commands/version), which sets the versions `publish` uses.
- [Release flows](/concepts/release-flows) for the branch each flow publishes from.
