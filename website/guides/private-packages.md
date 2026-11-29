---
title: Private packages
description: Version an app or service that you never publish to a registry.
---

# Private packages

Use this for things you deploy but never publish to npm, such as a backend service or an internal tool. You still want version numbers, a changelog and release notes for them. Put them in their own flow and mark them `private: true`.

For how flows group packages, see [Release flows](/concepts/release-flows). For what `publish` skips, see [publish](/commands/publish).

The commands below run in a playground built from the `three-flows` preset. Run `pnpm playground three-flows` in a VersionFlow checkout, then `cd .playground`. See [Playground](/introduction/playground). The CLI is `./vf` there. The preset names the flow for the private package `aws`. In your repo, you might call it `internal`.

## Set it up

1. Set `"private": true` in the package's `package.json`. This is the only supported way to mark a package as unpublished. There is no flow option for it.
2. Give the package its own flow, so its changesets and releases stay apart from your published packages:

```json
{
  "releaseFlows": {
    "npm": {
      "type": "stable",
      "include": ["@vf/lib"],
      "releaseBranch": "main"
    },
    "aws": {
      "type": "stable",
      "include": ["@vf/service"],
      "releaseBranch": "main"
    }
  }
}
```

The package in the playground looks like this:

```json
{
  "name": "@vf/service",
  "version": "1.0.0",
  "private": true,
  "publishConfig": {
    "access": "public"
  }
}
```

A separate flow keeps the service's changesets apart from the library's. It also lets you run `version --flows aws` when you deploy the service on its own schedule.

## Version it

Private packages take part in `version` like any other package. The preset ships a pending changeset for each flow:

```bash
./vf status
```

```text
Release preview — nothing has been written. Run "versionflow version" to apply it.

npm (stable)
  Packages
    @vf/lib  1.0.0 → 1.1.0
  Changesets
    a published package changes  a.md
  Removed changesets
    a.md

aws (stable)
  Packages
    @vf/service  1.0.0 → 1.0.1
  Changesets
    a private, never-published package changes  a.md
  Removed changesets
    a.md
```

`./vf version` bumps `services/api/package.json` to `1.0.1` and writes the service's `CHANGELOG.md`, the same as for `@vf/lib`.

## Publish skips it

`publish` publishes the versions in `package.json`, so run `version` first:

```bash
./vf version
```

It prints the same plan as `status` above and applies it. Then `publish` skips the private package:

```bash
./vf publish --dry-run
```

```text
Registry: http://127.0.0.1:4873/

npm
  To publish
    @vf/lib  1.1.0  (latest)

next
  To publish
    @vf/widget  1.0.0  (latest)

Dry run: no packages were published.
Git tags (dry run, none created)
  + @vf/lib@1.1.0  would be created
  + @vf/widget@1.0.0  would be created
  + @vf/service@1.0.1  would be created
```

The `aws` flow is absent from the plan. The private `@vf/service` still gets a git tag, as every versioned package does. See [Git tags](/concepts/publishing#git-tags). Asking for the flow directly publishes nothing either:

```bash
./vf publish --flows aws --dry-run
```

```text
Nothing to publish — no publishable packages in "aws". Private packages are never published.
Git tags (dry run, none created)
  + @vf/service@1.0.1  would be created
```

(`--dry-run` still asks the registry which versions exist, so a registry must be running. In the playground, start it with `pnpm playground:registry`.)

## Deploy from the version

After `version` has run, your deploy step can read the version from `package.json` and use it to tag the build.
