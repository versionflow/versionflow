---
title: Release flows
description: How stable and prerelease flows decide which branch releases what, with a three-flow example.
---

# Release flows

A release flow groups packages and ties them to the branches they release from. Every package belongs to at most one flow. A package in no flow is never versioned. The workspace root `package.json` is never versioned or published; put published code in a workspace package. A repository can have as many flows as it needs. Flows on different branches release independently; flows that share a branch release together.

## Stable flows

A stable flow releases plain SemVer from one branch. Each release takes the largest bump among the changesets since the last one.

```json [.versionflow/config.json]
{
  "releaseFlows": {
    "sdk": {
      "type": "stable",
      "releaseBranch": "main",
      "include": ["@acme/sdk"]
    }
  }
}
```

A stable flow publishes under `latest` unless it sets [`distTag`](/reference/config#disttag). A maintenance branch for an older line changes its own copy of the config: `releaseBranch` names that branch and `distTag` names the line, such as `v1-lts`. See [Backporting](/guides/backporting).

## Prerelease flows

A prerelease flow has named stages, such as `nightly` and `beta`. Each stage is pinned to its own release branch and adds its own suffix to the version, like `1.2.0-beta.0`. A separate `stableReleaseBranch` promotes the package to a stable version.

```json [.versionflow/config.json]
{
  "releaseFlows": {
    "app": {
      "type": "prerelease",
      "stableReleaseBranch": "stable",
      "prereleaseStages": {
        "nightly": { "tag": "nightly", "releaseBranch": "main" },
        "beta": { "tag": "beta", "releaseBranch": "beta" }
      },
      "include": ["@acme/app"]
    }
  }
}
```

Changesets stay in the repository while a package moves through stages. The stable release consumes them. The [flow state](/concepts/flow-state) tracks what each stage has released.

## The branch decides the stage

The current git branch picks the stage a `version` run works in. On `beta`, the `app` flow above releases the `beta` stage. On `stable`, it releases the stable version. A stable flow only runs on its `releaseBranch`.

A flow refuses to run from a branch it is not configured for. The error names the branches that flow accepts.

## Several flows in one repository

This config combines a stable flow, a prerelease flow, and a second stable flow.

```json [.versionflow/config.json]
{
  "releaseFlows": {
    "sdk": {
      "type": "stable",
      "releaseBranch": "main",
      "include": ["@acme/sdk"]
    },
    "app": {
      "type": "prerelease",
      "stableReleaseBranch": "stable",
      "prereleaseStages": {
        "nightly": { "tag": "nightly", "releaseBranch": "main" },
        "beta": { "tag": "beta", "releaseBranch": "beta" }
      },
      "include": ["@acme/app"]
    },
    "internal": {
      "type": "stable",
      "releaseBranch": "main",
      "include": ["@acme/tooling"]
    }
  }
}
```

By default, `version`, `status` and `publish` act on every flow. The branch must then be valid for all of them. On `main` this works, because `sdk`, `app` (its `nightly` stage) and `internal` all accept it. On `beta` only `app` accepts the branch, so name it:

```bash
versionflow version --flows app
```

`--flows` takes a comma-separated list of flow names. A name that is not in the config fails with an error that lists the unknown names.

Flows that share a release branch release together. One `version` run versions all of them in one commit. A package that depends on a package in another of those flows gets its dependent bump in the same run, and `publish` publishes dependencies first across all of them. Narrowing the run with `--flows` leaves the other flows out entirely, including the dependent bumps they would have received. See [Dependent packages](/concepts/version-bump-rules#dependent-packages).

## Rules the config enforces

- A package can be in only one flow.
- Two stages of a flow, or a stage and `stableReleaseBranch`, cannot share a branch.
- `stable` is a reserved stage name.

The full list of fields and checks is in the [config reference](/reference/config#release-flows).
