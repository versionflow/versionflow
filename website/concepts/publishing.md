---
title: Publishing
description: How publish picks the dist-tag, the order it publishes packages in, and the git tags it creates.
---

# Publishing

The `publish` command pushes the versions in each package's `package.json` to the registry. Run `version` first to bump versions and update changelogs. `publish` then publishes whatever is in `package.json`. For the options, see [publish](/commands/publish).

## How it works

1. VersionFlow validates the config and resolves the flows. By default it uses all of them.
2. It checks the current git branch against each selected flow's release branches.
3. It detects the repository's package manager. npm, pnpm and Yarn are supported. See [Package managers](#package-managers). The detected tool queries the registry and publishes, so it resolves `workspace:` and `catalog:` specifiers natively.
4. It builds a publish plan. For each non-private package in the selected flows, it checks whether the version in `package.json` is already on the registry. It skips versions that are already there, so `publish` is safe to re-run. It also checks the [`latest` guard](#the-latest-guard).
5. It prints the plan, grouped by release flow. With `--dry-run` the command lists the git tags it would create and stops here.
6. After confirmation, or with `--yes`, it publishes the packages.
7. It creates a local git tag for each package version, unless the flow sets `gitTags: false`. See [Git tags](#git-tags).

## Dist-tags

The npm dist-tag comes from the flow and the current branch:

- **Stable flow**: its [`distTag`](/reference/config#disttag), or `latest` when it has none.
- **Prerelease flow** on its `stableReleaseBranch`: `latest`.
- **Prerelease flow** on a stage's `releaseBranch`: that stage's `tag`, such as `next`.

A maintenance branch for an older line sets `distTag` in its own copy of the config, so its releases do not move `latest`. See [Backporting](/guides/backporting).

### A first publish also sets `latest`

When a package has never been published, the registry points `latest` at its first version, whatever tag it was published under. The first `next` prerelease of a new package therefore also becomes `latest`. `publish` and `publish-snapshot` print a warning for each such package after the plan, and then publish it as usual:

```text
! @vf/widget has never been published, so publishing it under next also points latest at 1.1.0-next.0.
```

The warning does not change the exit status.

### The `latest` guard

`publish` never moves `latest` to a lower version. When a package would publish under `latest` at a version lower than the one `latest` points to on the registry, `publish` stops before it publishes anything. It names every such package in one error and exits with status 1:

```text
error  Publish failed: Refusing to move the "latest" dist-tag to a lower version. Nothing was published.
  @vf/widget 1.4.1 (flow "main") — "latest" is 2.0.0
Releasing an older line from a maintenance branch? Set "distTag" on the stable flow in that branch's .versionflow/config.json (e.g. "v1-lts"). See https://versionflow.github.io/versionflow/guides/backporting
```

This usually means a maintenance branch is missing its `distTag`. The guard:

- applies whenever the tag is `latest`: a stable flow without `distTag`, and the stable release of a prerelease flow.
- does not apply to any other tag.
- does not apply to a package with no `latest` on the registry yet.
- does not apply to a version that is already published. That version is skipped as usual.
- runs in `--dry-run` too, so a dry run fails where the real run would.

The registry answers which versions exist and where `latest` points in one query per package.

## Ordering and failures

Packages are published in dependency order. A dependency is always published before any package that depends on it, across all flows. If a package fails to publish, the command stops. It reports the failure and marks the remaining packages as skipped, because they may reference the failed version. Packages that were already published cannot be rolled back. The command exits non-zero when any package failed.

## Package managers

The package manager is detected from the `packageManager` field in the root `package.json`, or from the lockfile.

| Package manager    | Published versions read with                      | Published with                 | Registry and auth config |
| ------------------ | ------------------------------------------------- | ------------------------------ | ------------------------ |
| npm                | `npm view <pkg> versions dist-tags`               | `npm publish --tag <tag>`      | `.npmrc`, `npm_config_*` |
| pnpm               | `pnpm view <pkg> versions dist-tags`              | `pnpm publish --tag <tag>`     | `.npmrc`, `npm_config_*` |
| Yarn Berry (2+)    | `yarn npm info <pkg> --fields versions,dist-tags` | `yarn npm publish --tag <tag>` | `.yarnrc.yml`, `YARN_*`  |
| Yarn classic (1.x) | `npm view`, as for npm                            | `npm publish`, as for npm      | `.npmrc`, as for npm     |

`pnpm publish` runs with `--no-git-checks`, because VersionFlow already checks the branch. `npm publish` and `yarn npm publish` make no such checks.

### Yarn Berry and Yarn classic

A `packageManager` field such as `yarn@4.x` means Yarn Berry, and `yarn@1.x` means Yarn classic. Without the field, the nearest `yarn.lock` decides: Berry writes a YAML lockfile with a `__metadata:` block, classic writes `# yarn lockfile v1`.

Yarn classic has no `workspace:` protocol, so its packages are published with npm, which reads the same `.npmrc`. VersionFlow prints `Yarn classic (1.x) detected: publishing with npm.` when it does this.

For Yarn Berry:

- Yarn Berry does not read `.npmrc`. Its registry and auth settings are in `.yarnrc.yml` or in `YARN_*` variables. The token is `npmAuthToken`, or `YARN_NPM_AUTH_TOKEN` in the environment.
- Yarn replaces `workspace:` ranges with real versions and applies `publishConfig` when it packs the package.
- The publish registry is, in order: `publishConfig.registry` in the package, `npmScopes.<scope>.npmPublishRegistry`, `npmPublishRegistry`, then `npmRegistryServer`. The `Registry:` line in the plan and the report show it.
- Published versions are read with `yarn npm info`, which asks the fetch registry: `npmScopes.<scope>.npmRegistryServer`, then `npmRegistryServer`. If `npmPublishRegistry` points elsewhere, the fetch registry must serve what you publish, or `publish` tries those versions again.
- `yarn npm publish` needs an installed project. Run `yarn install` before `publish`, as CI usually does.
- When `version` rewrites a pinned range such as `workspace:^1.0.0`, `yarn.lock` goes stale. Publishing still works, but `yarn install --immutable` fails until you run `yarn install` and commit the lockfile with the version changes. Wildcard ranges such as `workspace:^` never change, so they never need this.

## npm-compatible registries

`publish` publishes to whatever registry the package manager is configured for. It has no registry setting of its own, so any npm-compatible registry works. Only [`publish-snapshot`](/commands/publish-snapshot) takes a registry from VersionFlow.

For npm, pnpm and Yarn classic, point the scope at the registry in `.npmrc` and give it a token. For GitHub Packages:

```ini [.npmrc]
@acme:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

The package manager reads `GITHUB_TOKEN` from the environment. GitLab works the same way, with the registry URL of your GitLab project or group.

For Yarn Berry, set the scope in `.yarnrc.yml` instead:

```yaml [.yarnrc.yml]
npmScopes:
  acme:
    npmRegistryServer: 'https://npm.pkg.github.com'
    npmPublishRegistry: 'https://npm.pkg.github.com'
    npmAuthToken: '${GITHUB_TOKEN}'
```

Set both registry fields. Yarn publishes to `npmPublishRegistry`, and `publish` reads published versions from `npmRegistryServer`. See [Yarn Berry and Yarn classic](#yarn-berry-and-yarn-classic).

To send one package to a different registry, set `publishConfig.registry` in its `package.json`. It wins over the scope for every package manager. The `Registry:` line in the plan shows where each package goes. Published versions are still read from the registry the scope points at, so that registry must serve the package too, or `publish` tries those versions again.

## Git tags

After the packages are published, `publish` creates a lightweight git tag for each package version. The tag is named `<package name>@<version>`, such as `@acme/sdk@1.2.0`. This is the naming `changeset publish` uses. Tagging runs after every package has been published, so a tag problem never stops a publish.

A package gets a tag when:

- the run published it,
- its version was already on the registry and the tag is missing, so a re-run creates any tag a previous run missed,
- it is `private: true` and its flow versions it, and the tag is missing.

A package that failed to publish, or was skipped after a failure, gets no tag.

Every tag of a run points at the commit `HEAD` was on when tagging started. Lightweight tags need no git identity and no signing key. `publish` passes `--no-sign`, so a `tag.gpgSign` setting does not turn them into signed tags.

`publish` never moves or deletes a tag:

- A tag that already exists is left alone and reported as already existing.
- A tag for a version this run published that points at another commit is reported as a conflict. It is a warning. The tag stays where it is, and the exit status is not affected.

If a tag cannot be created, `publish` reports it and exits 1. Run `publish` again to create the missing tags. Versions already on the registry are skipped.

The tags are local. `publish` never pushes them and never creates GitHub releases. Push them yourself. See [Pushing git tags](/guides/releasing-from-ci#pushing-git-tags).

Set `gitTags` to `false` on a flow to turn tagging off for it. See [Config](/reference/config#git-tags). `publish-snapshot` never creates tags. For the report fields and the output, see [publish](/commands/publish#report-file).

## Prerequisites

- Build your packages before publishing. `publish` does not build.
- Registry authentication comes from your package manager's own config, as it does for a manual publish. [Package managers](#package-managers) lists where each one reads it. VersionFlow adds no auth flags. It runs the package manager with the full environment, so npm's [trusted publishing](/guides/releasing-from-ci#publishing-with-trusted-publishing-oidc) and provenance are handled by the package manager.
- Fetch existing tags before publishing in CI. A shallow checkout without tags makes every missing tag look new. See [Releasing from CI](/guides/releasing-from-ci#pushing-git-tags).
