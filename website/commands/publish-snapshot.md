---
title: publish-snapshot
description: Publish throwaway snapshot versions of chosen packages to a snapshot registry.
---

# publish-snapshot

## What it does

`publish-snapshot` publishes a temporary version of the packages you choose to a registry of your choice. The version has the form `0.0.0-<UTC timestamp>`, for example `0.0.0-20261022180858`. Changesets, `package.json` files and the rest of the repo stay as they are once the command finishes. Use it to try a change in another project before you release it.

Only public packages that belong to a release flow can be snapshotted. The command works on any branch, but not on a detached `HEAD`.

A package that has never been published to the snapshot registry gets `latest` on its first snapshot too. `publish-snapshot` asks the registry and warns about each such package, then publishes it anyway. See [A first publish also sets `latest`](/concepts/publishing#a-first-publish-also-sets-latest).

## Usage

```bash
versionflow publish-snapshot [options]
```

## Options

| Flag                    | Argument     | Default                                         | Description                                                   |
| ----------------------- | ------------ | ----------------------------------------------- | ------------------------------------------------------------- |
| `--packages <packages>` | `<packages>` | asked                                           | Comma separated list of packages to publish. May be repeated. |
| `--registry <url>`      | `<url>`      | `snapshot.registry` from the config             | Registry to publish the snapshot to.                          |
| `--tag <tag>`           | `<tag>`      | `snapshot.tag` from the config, else `snapshot` | Dist-tag to publish the snapshot under. Never `latest`.       |
| `--dry-run`             |              | off                                             | Print the publish plan and exit without publishing.           |
| `--yes`                 |              | off                                             | Skip the confirmation prompt.                                 |
| `--report-file <path>`  | `<path>`     | none                                            | Write a JSON report of the run to this file.                  |
| `--no-interactive`      |              | off                                             | Never prompt, even in a terminal. On when `CI` is set.        |
| `-h, --help`            |              |                                                 | Display help for the command.                                 |
| `-v, --version`         |              |                                                 | Print the CLI version.                                        |

A registry is required. Pass `--registry` or set `snapshot.registry` in `.versionflow/config.json`. The flag wins. See [snapshot](/reference/config#snapshot).

The package manager (npm, pnpm or Yarn) is detected as for [publish](/commands/publish).

### How the registry is forced

The snapshot must land on the snapshot registry whatever your package manager config says. Each snapshot `package.json` gets `publishConfig.registry` set to it for the duration of the run. On top of that:

- **npm and pnpm** get `--registry <url>` and `--@scope:registry=<url>`, so a scoped registry in `.npmrc` does not win.
- **Yarn Berry** has no `--registry` flag. VersionFlow sets `YARN_NPM_REGISTRY_SERVER` and `YARN_NPM_PUBLISH_REGISTRY` for the publish. Yarn cannot set `npmScopes` from the environment, so a scope's `npmPublishRegistry` in `.yarnrc.yml` outranks those variables. The `publishConfig.registry` above outranks the scope in turn, which keeps scoped packages on the snapshot registry. If anything still points the package at another registry, VersionFlow fails before publishing rather than sending it there.

Yarn authenticates to the snapshot registry with an `npmRegistries` entry for that URL in `.yarnrc.yml`, or with a top-level `npmAuthToken` (`YARN_NPM_AUTH_TOKEN`). A token set under `npmScopes.<scope>` is sent for that scope's packages to whichever registry they publish to, the snapshot registry included.

## When prompts are off

[Without a terminal](/reference/exit-codes#without-a-terminal) says when prompts are off.

Pass these flags:

- `--packages`
- `--yes`, unless you pass `--dry-run`
- `--registry`, unless `snapshot.registry` is set in the config

The command checks all flags first and lists every missing one in a single error. It publishes nothing in that case.

## Exit status

| Code | Meaning                                                                                                                                                                                                    |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | The snapshot was published, or the dry run finished, or every package in the release flows is private, so there is nothing to offer at the prompt, or you answered "no" at the confirmation prompt.        |
| 1    | Any failure: invalid flags, missing flags when prompts are off, a private package in `--packages`, invalid config, a detached `HEAD` or no git repository, or at least one package that failed to publish. |
| 130  | You pressed Ctrl-C at a prompt, or interrupted the publish. The `package.json` files are restored first.                                                                                                   |
| 143  | The process received `SIGTERM` during the publish. The `package.json` files are restored first.                                                                                                            |

See [Exit codes](/reference/exit-codes) for the scheme every command follows.

## Report file

`--report-file` writes the same JSON document as [publish](/commands/publish#report-file), without `gitTags`, because a snapshot creates no tags. The file is written for every run that reaches a plan, unless you press Ctrl-C.

## Examples

Show the plan. Without `--tag`, the tag is `snapshot`:

```bash
versionflow publish-snapshot --packages @vf/widget --registry http://localhost:4873 --dry-run
```

```text
Registry: http://localhost:4873/

main
  To publish
    @vf/widget  0.0.0-20261022180832  (snapshot)

Dry run: no packages were published.
```

Pick a dist-tag and write a report:

```bash
versionflow publish-snapshot --packages @vf/widget --registry http://localhost:4873 --tag pr-42 --dry-run --report-file report.json
```

```text
Registry: http://localhost:4873/

main
  To publish
    @vf/widget  0.0.0-20261022180832  (pr-42)

Dry run: no packages were published.
```

```json
{
  "dryRun": true,
  "cancelled": false,
  "branch": "release/next",
  "success": true,
  "packages": [
    {
      "name": "@vf/widget",
      "flow": "main",
      "version": "0.0.0-20261022180832",
      "tag": "pr-42",
      "registry": "http://localhost:4873/",
      "outcome": "pending"
    }
  ]
}
```

Publish for real:

```bash
versionflow publish-snapshot --packages @vf/widget --registry http://127.0.0.1:4873 --tag pr-42 --yes
```

```text
Registry: http://127.0.0.1:4873/

main
  To publish
    @vf/widget  0.0.0-20261022180858  (pr-42)

npm notice
npm notice 📦  @vf/widget@0.0.0-20261022180858
npm notice Tarball Contents
npm notice 172B CHANGELOG.md
npm notice 173B package.json
npm notice Tarball Details
npm notice name: @vf/widget
npm notice version: 0.0.0-20261022180858
npm notice filename: vf-widget-0.0.0-20261022180858.tgz
npm notice package size: 359 B
npm notice unpacked size: 345 B
npm notice shasum: 3e594a2cc3f8b04d3ccc998b0e02e54b5a70e75f
npm notice integrity: sha512-6sqJfnIcGQCO5[...]sim4CniFNHuSw==
npm notice total files: 2
npm notice
npm notice Publishing to http://127.0.0.1:4873/ with tag pr-42 and public access
+ @vf/widget@0.0.0-20261022180858
main
    ✓ @vf/widget  0.0.0-20261022180858  (pr-42)
```

Missing flags when prompts are off:

```bash
versionflow publish-snapshot --dry-run
```

```text
error  Encountered 2 problem(s) with the command options:
  1. --packages is required when not running interactively
  2. A snapshot registry is required: pass --registry or set "snapshot.registry" in .versionflow/config.json
```

## See also

- [Configuration reference](/reference/config#snapshot) for `snapshot.registry` and `snapshot.tag`.
- [publish](/commands/publish) for real releases.
- [Publishing](/concepts/publishing) for package manager detection.
