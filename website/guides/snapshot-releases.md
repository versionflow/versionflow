---
title: Snapshot releases
description: Publish throwaway versions of chosen packages to a snapshot registry to test them before a release.
---

# Snapshot releases

A snapshot is a temporary build of the packages you choose, published under a version like `0.0.0-20261022182937`. Nothing in your repo changes. Use one when another project or machine must install your change before you release it.

For every flag, see [publish-snapshot](/commands/publish-snapshot). For the config defaults, see the [snapshot settings](/reference/config#snapshot).

## When to use it

- **Release PRs.** You want to install what a release pull request would ship, before it merges. Your CI works out which packages the PR bumps and passes them to `--packages`.
- **Engineer testing.** You want to try your branch in a consumer, such as a staging service or a sample app. You pick the packages and publish from any branch.

In both cases the consumer installs an exact snapshot version from the snapshot registry. Run snapshots on demand, for example from a PR comment or a manual workflow. Do not run one on every push. Registry storage fills quickly.

## What you need

A registry that is not npmjs.org. The command has no default and never falls back to the public registry. A private Verdaccio instance, or any registry your consumers can reach, works.

Give it with `--registry` or set it once in `.versionflow/config.json`:

```json
{
  "snapshot": {
    "registry": "https://registry.example.com/",
    "tag": "snapshot"
  }
}
```

The flag wins over the config. The tag defaults to `snapshot`, so a snapshot never moves `latest`.

## Try it in the playground

The commands below run in a playground built from the `simple` preset, where `@vf/app` depends on `@vf/ui`. Run `pnpm playground simple` in a VersionFlow checkout, then `cd .playground`. See [Playground](/introduction/playground). The CLI is `./vf` there.

Without a registry the command stops:

```bash
./vf publish-snapshot --packages @vf/ui --dry-run
```

```text
error  Encountered 1 problem(s) with the command options:
  1. A snapshot registry is required: pass --registry or set "snapshot.registry" in .versionflow/config.json
```

Start the playground registry in a second terminal. It is a disposable local Verdaccio on port 4873:

```bash
pnpm playground:registry
```

Preview the plan first. `--dry-run` publishes nothing:

```bash
./vf publish-snapshot --packages @vf/ui,@vf/app --registry http://127.0.0.1:4873 --tag button --dry-run
```

```text
Registry: http://127.0.0.1:4873/

stable
  To publish
    @vf/ui  0.0.0-20261022182936  (button)
    @vf/app  0.0.0-20261022182936  (button)

Dry run: no packages were published.
```

Both packages get one shared version. They are listed in dependency order. Now publish:

```bash
./vf publish-snapshot --packages @vf/ui,@vf/app --registry http://127.0.0.1:4873 --tag button --yes
```

```text
Registry: http://127.0.0.1:4873/

stable
  To publish
    @vf/ui  0.0.0-20261022182937  (button)
    @vf/app  0.0.0-20261022182937  (button)

npm notice Publishing to http://127.0.0.1:4873/ with tag button and public access
+ @vf/ui@0.0.0-20261022182937
npm notice Publishing to http://127.0.0.1:4873/ with tag button and public access
+ @vf/app@0.0.0-20261022182937
stable
    ✓ @vf/ui  0.0.0-20261022182937  (button)
    ✓ @vf/app  0.0.0-20261022182937  (button)
```

(The output is trimmed to the lines that matter. The package manager prints more.)

The published `@vf/app` depends on the `@vf/ui` snapshot, not on `^1.0.0`:

```json
{ "@vf/ui": "0.0.0-20261022182937" }
```

Your working tree is untouched. `git status` is clean and `packages/app/package.json` still says `"@vf/ui": "^1.0.0"`. Changesets are not consumed.

## Install it

Illustrative. In the consumer, point the package manager at the snapshot registry and install the exact version or the tag:

```bash
npm install @vf/app@button --registry http://127.0.0.1:4873
```

An exact version is safer in CI, because a tag moves with every snapshot.

## Choose the packages

The command publishes exactly the packages you name. It does not add their dependencies. If `@vf/app` depends on `@vf/ui` and the consumer needs your change to both, name both.

Only public packages that belong to a release flow can be snapshotted.

When prompts are off, pass `--packages` and `--yes`. See [When prompts are off](/commands/publish-snapshot#when-prompts-are-off).
