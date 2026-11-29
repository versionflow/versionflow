---
title: init
description: Create the .versionflow/config.json file that defines your release flows.
---

# init

## What it does

`init` creates `.versionflow/config.json`. Run it once per repository. With `--yes` it writes a default configuration: one stable release flow named `default` that includes every workspace package. Without `--yes` it asks you questions in a terminal and builds the config from your answers. The release branch question is pre-filled with the remote's default branch (`origin/HEAD`), or the current branch. It refuses to run if the config file already exists.

Both forms put a `$schema` key first in the file. It points at the [JSON Schema](/reference/config#json-schema) published with the installed `@versionflow/config` version, so editors offer completion and flag mistakes as you edit the file. VersionFlow itself ignores the key.

## Usage

```bash
versionflow init [options]
```

## Options

| Flag                        | Argument   | Default | Description                                                                                                            |
| --------------------------- | ---------- | ------- | ---------------------------------------------------------------------------------------------------------------------- |
| `--yes`                     |            | off     | Write a default configuration without prompting: one stable release flow named "default" with every workspace package. |
| `--release-branch <branch>` | `<branch>` | none    | Release branch for the default flow. Required with `--yes`, and rejected without it.                                   |
| `--no-interactive`          |            | off     | Never prompt, even in a terminal. On when `CI` is set.                                                                 |
| `-h, --help`                |            |         | Display help for the command.                                                                                          |
| `-v, --version`             |            |         | Print the CLI version.                                                                                                 |

## When prompts are off

[Without a terminal](/reference/exit-codes#without-a-terminal) says when prompts are off.

`init` needs `--yes`. Without it, the command exits with an error and writes nothing. `--yes` is the only non-interactive form of `init`.

`--yes` also needs `--release-branch`. Without it, the command exits with an error and writes nothing.

## Exit status

| Code | Meaning                                                                                                                                                                                                 |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | The config was written.                                                                                                                                                                                 |
| 1    | Any failure: the config already exists, `--yes` without `--release-branch`, `--release-branch` without `--yes`, an empty `--release-branch`, no workspace packages, or no `--yes` when prompts are off. |
| 130  | You pressed Ctrl-C at a prompt (nothing written).                                                                                                                                                       |

See [Exit codes](/reference/exit-codes) for the scheme every command follows.

## Examples

Write the default config in a non-interactive shell, releasing from `main`:

```bash
versionflow init --yes --release-branch main
```

```text
Configuration file written at .versionflow/config.json. It can be edited manually at any time.
Prerelease flows, change presets and linked versions can be added by editing the config file.
```

The file contains one stable flow, plus the `$schema` reference for your installed version:

```json
{
  "$schema": "https://unpkg.com/@versionflow/config@<version>/schema.json",
  "releaseFlows": {
    "default": {
      "type": "stable",
      "releaseBranch": "main",
      "include": ["@vf/widget"]
    }
  }
}
```

`--yes` without `--release-branch`:

```text
error  Encountered 1 problem(s) with the command options:
  1. --release-branch is required with --yes: the release branch for the default flow, usually main.
```

Running `init` again reports the existing file and changes nothing:

```text
error  Configuration file already exists in .versionflow/config.json
```

Prompts off and no `--yes`:

```text
error  Encountered 2 problem(s) with the command options:
  1. --yes is required when not running interactively
  2. --release-branch is required with --yes: the release branch for the default flow, usually main.
```

## See also

- [Configuration reference](/reference/config) for every field you can add after `init`.
- [Release flows](/concepts/release-flows) for stable and prerelease flows.
- [changeset](/commands/changeset), the next command to run.
