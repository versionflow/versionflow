---
title: Playground
description: Try VersionFlow in a throwaway monorepo before you adopt it.
---

# Playground

The playground builds a throwaway monorepo and gives you a `./vf` command to run against it. You write a changeset, run `version` and watch real `package.json` and `CHANGELOG.md` files change, in a directory you can delete.

The monorepo is either a copy of your own repository's shape or one of three presets. Nothing touches your real repository. The playground lives in `.playground/` at the root of a VersionFlow checkout and is rebuilt from scratch every time you run the command.

## Setup

Clone the VersionFlow repository and install its dependencies:

```bash
git clone https://github.com/versionflow/versionflow.git
cd versionflow
pnpm install
```

`pnpm playground` builds the CLI before it builds the playground, so `./vf` always runs the current checkout.

## Start from a preset

Three presets cover the main cases:

| Preset        | Shape                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------ |
| `simple`      | Two packages, `@vf/app` depending on `@vf/ui`, in one stable release flow.                                   |
| `prerelease`  | One package in a prerelease flow: stable releases from `main`, and a `next` stage on its own release branch. |
| `three-flows` | Three independent flows: a published library, a private service under `services/` and a prerelease.          |

```bash
pnpm playground simple
cd .playground
```

Every preset ships a config, a pending changeset and four change presets (`feature`, `fix`, `breaking` and `internal`), so `./vf status` and `./vf version` work at once. The `simple` preset looks like this:

```text
.playground/
├── packages/
│   ├── app/                ← @vf/app, depends on @vf/ui
│   │   ├── node_modules/
│   │   │   └── @vf/ui →  ../../../ui
│   │   └── package.json
│   └── ui/                 ← @vf/ui
│       └── package.json
├── .versionflow/
│   ├── config.json         ← one stable flow, four change presets
│   └── stable/
│       └── a.md            ← a pending changeset
├── .npmrc                  ← points publishing at the local registry
├── .gitignore
├── package.json
├── pnpm-workspace.yaml
└── vf                      ← runs the built CLI
```

`pnpm playground` without a preset lists the available ones:

```text
Error: No preset given. Available presets: prerelease, simple, three-flows
```

## Build it from your own repo

```bash
pnpm playground --from /path/to/your-monorepo
```

This finds the packages the same way the CLI does, then reproduces the shape of the repository:

- Package names, versions and `private: true` flags.
- The `dependencies`, `devDependencies`, `peerDependencies` and `optionalDependencies` between packages, exactly as written, `workspace:*` included. The dependent-bump rule depends on the specifier, so the playground does not rewrite it.
- The directory of each package. `apps/web` stays at `apps/web`.
- The workspace layout and the package manager: pnpm, npm or Yarn. A Yarn repository, classic included, becomes a Yarn 4 workspace, which needs `yarn` on your `PATH`, for example through `corepack enable`.
- pnpm catalogs from `pnpm-workspace.yaml`, so a `catalog:` specifier still resolves.
- `.versionflow/config.json`, when the repository has one. Pass `--no-config` to leave it out and run [`init`](/commands/init) in the playground yourself.

It does not copy source files, scripts, READMEs or `node_modules`. The packages are linked into each other's `node_modules`, so publishing resolves internal dependencies without an install. Each `package.json` keeps only what VersionFlow reads:

```json
{
  "name": "app",
  "version": "1.2.0",
  "dependencies": {
    "ui": "^1.0.0"
  },
  "publishConfig": {
    "access": "public"
  }
}
```

A relative `--from` path is resolved against the root of the VersionFlow checkout.

The playground has profiles for pnpm, npm and Yarn. For any other package manager, `--from` fails and names what it detected:

```text
Error: Detected package manager "bun", which the playground has no profile for. Pass --package-manager pnpm to model it as pnpm instead.
```

Pass that flag to write the playground as a pnpm workspace:

```bash
pnpm playground --from /path/to/your-monorepo --package-manager pnpm
```

## Try the commands

In `.playground`, `./vf` is the CLI. These pages run in the playground and show the output of each step:

- [Getting started](/introduction/getting-started) creates a config, writes a changeset, applies it and publishes.
- [Prerelease channel](/guides/prerelease-channel) moves a package through `next` and `beta` to a stable version, with the `prerelease` preset.
- [Previewing a release](/guides/previewing-a-release) and [Private packages](/guides/private-packages) use the `three-flows` preset.
- [Backporting](/guides/backporting) and [Snapshot releases](/guides/snapshot-releases) publish to the local registry.

## Publish to the local registry

Publishing from the playground goes to a disposable local registry, never to npm. Every playground is wired to `http://127.0.0.1:4873/`, so `./vf publish` can only reach that registry. When the registry is not running, publishing fails on a refused connection.

Start it in a second terminal and leave it running:

```bash
pnpm playground:registry
```

```text
Playground registry listening on http://127.0.0.1:4873/
Press Ctrl+C to stop.
```

Then publish from the first terminal:

```bash
cd .playground
./vf publish
```

The packages have no source files, so a publish exercises the ordering, the dist-tags and the re-runs, not real package contents. The registry stores packages in a temporary directory. Stop it with Ctrl+C and everything it stored is gone.

## Start over

Every `pnpm playground` run deletes `.playground/` and rebuilds it. Version bumps, changelogs and changesets you added are gone, and the packages are back at their starting versions.

A rebuild asks first when `.playground/` already exists:

```text
$ pnpm playground simple

.playground/ already exists.
  Rebuilding replaces it entirely:
  — package.json versions, .versionflow/config.json, and the changesets
  it ships — goes back to its baseline.

? Rebuild it? (y/N)
```

Answering no, the default, leaves the directory alone. Pass `--yes` to skip the question. A scripted or piped run needs `--yes`, because nobody can answer.

`--keep` skips the deletion, but it does not keep the state you were in. The playground's own files (each `package.json`, `.versionflow/config.json` and the changesets the preset ships) are rewritten to their starting state on every run. Applied version bumps are reset and consumed changesets come back. `--keep` preserves only what you added yourself: extra files, a `node_modules` you installed by hand, and changesets under other names.

## Troubleshooting

**`Verdaccio failed to start: listen EADDRINUSE: address already in use 127.0.0.1:4873`.** Something is already listening on the registry's fixed port. Find it with `lsof -i :4873` on macOS or Linux and stop it, then run `pnpm playground:registry` again.

**`ERR_PNPM_FETCH_404` from `pnpm install`.** Do not run `pnpm install` in the playground. The packages have no source files, so their third-party dependencies are only names in a manifest, and the playground registry serves only what you publish to it. Internal dependencies are already linked when the playground is built, and `./vf publish` needs nothing else.

**`--from` fails with `Detected package manager "..."`.** The playground has profiles for pnpm, npm and Yarn only. Pass `--package-manager pnpm`. See [Build it from your own repo](#build-it-from-your-own-repo).
