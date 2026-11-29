---
title: Flow state
description: The per-flow state file, what it stores, and why it stores so little.
---

# Flow state

Flow state is a small JSON file that remembers what a prerelease flow has already released. It exists because that history cannot be recomputed from git or from the config.

## Where it lives

`.versionflow/<flow>/state.json`, in the same directory as the flow's [changesets](/concepts/changesets). `version` creates and updates it. You do not edit it by hand. The one exception is migrating an existing prerelease from Changesets, where you write it once. See [Prerelease state](/migrating-from-changesets#prerelease-state).

## What it stores

For each prerelease stage, the file lists the changesets that stage has released. A stable flow has no state file.

```json [.versionflow/app/state.json]
{
  "stages": {
    "nightly": {
      "releasedChangesets": [
        "brave-lion-dance-0684.md",
        "quiet-owl-sleep-4127.md"
      ]
    }
  }
}
```

| Field                               | Type             | Required | Description                                          |
| ----------------------------------- | ---------------- | -------- | ---------------------------------------------------- |
| `stages`                            | object           | No       | Maps a stage name to that stage's state.             |
| `stages.<stage>.releasedChangesets` | array of strings | Yes      | File names of the changesets the stage has released. |

Unknown properties are rejected. A file that is not valid JSON, or that fails these checks, stops the command with the problems listed.

## Why changesets are tracked

[Prerelease flows](/concepts/release-flows#prerelease-flows) keep changesets until the stable release. Without a record, the next release in a stage could not tell new changesets from ones it already shipped. The list is that record.

A stable release empties `stages`, because the changesets are gone and the stages start over.

## What it does not store

State holds only what the tool cannot recompute. Versions come from `package.json`. The current stage comes from the git branch. Branches and tags come from the [config](/reference/config). None of these is copied into the state file.
