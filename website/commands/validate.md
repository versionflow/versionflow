---
title: validate
description: Check the config and every changeset on any branch, without writing anything.
---

# validate

## What it does

`validate` checks the config, the flow-state files and every changeset in every flow folder. It runs on any branch and does not need git. It never prompts and writes nothing.

`status`, `version` and `publish` only run on a release branch, so a broken changeset is otherwise found only when `version` runs, often in CI after the merge. Run `validate` on a pull request, or after an agent writes a changeset, to catch it first.

It checks:

- **Config and flow state.** The same checks every command runs when it loads `.versionflow/config.json` and each flow's `state.json`. When these fail, `validate` reports them and skips the changesets, because those checks depend on the config.
- **Changeset files.** The file has a YAML front-matter block and the front matter is valid. See [Validation](/reference/changeset-file#validation) for the rules.
- **Flow packages.** Each package a flow's `include` names exists in the workspace, in every flow. A missing one is reported against `.versionflow/config.json` at `releaseFlows.<flow>.include.<index>`.
- **Packages.** Each package a changeset names exists in the workspace and is in the `include` list of the flow the changeset belongs to.

`validate` does not check that a branch has a changeset, and it does not compute versions. Use [status](/commands/status) on a release branch for that.

## Usage

```bash
versionflow validate [options]
```

## Options

| Flag               | Argument | Default | Description                                        |
| ------------------ | -------- | ------- | -------------------------------------------------- |
| `--json`           |          | off     | Print the result as JSON to stdout.                |
| `--no-interactive` |          | off     | Accepted by every command. This one never prompts. |
| `-h, --help`       |          |         | Display help for the command.                      |
| `-v, --version`    |          |         | Print the CLI version.                             |

## When prompts are off

`validate` never prompts, so it behaves the same with or without a terminal, and `--no-interactive` or `CI` change nothing. Use `--json` for output that scripts can parse.

## Exit status

| Code | Meaning                                                                                                                                                                                                                  |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0    | The config, the flow state and every changeset are valid, including when there are no changesets.                                                                                                                        |
| 1    | Any failure: a missing or invalid config, an invalid flow-state file, an invalid changeset, or a changeset that names a package its flow does not include or that does not exist. Every problem found is reported first. |

With `--json`, the report is printed for both codes, and its `valid` field matches the exit status. `validate` never prompts, so it never exits 130. See [Exit codes](/reference/exit-codes) for the scheme every command follows.

## JSON output

`--json` prints one document to stdout, valid or not. Nothing is printed to stderr for the problems it lists. Additions to the document are non-breaking. Renames and removals are breaking.

| Field                | Type    | Description                                                                                                                  |
| -------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `valid`              | boolean | Whether no problems were found. Matches the exit status.                                                                     |
| `problems[]`         | array   | Every problem found, grouped by file in the order they were checked. Empty when `valid` is true.                             |
| `problems[].file`    | string  | The file the problem is in.                                                                                                  |
| `problems[].message` | string  | What is wrong, as plain text.                                                                                                |
| `problems[].path`    | string  | Where in the file's data, dot-separated, such as `packages` or `bumpType`. Omitted when the problem is about the whole file. |

`file` is relative to the repository root and uses `/` separators.

## Examples

Check a feature branch. In these examples `main` is the name of the flow:

```bash
versionflow validate
```

```text
✓ Config and 2 changesets in 1 flow are valid.
```

A changeset that names a package the flow does not include, a package that does not exist, and a changeset without a bump type:

```text
error  Encountered 2 problem(s) while validating changeset in .versionflow/main/b.md:
  1. Package "@vf/docs" is not included in "main" release flow config "include" array. at packages
  2. Package "@vf/ui" does not exist in the workspace. at packages

error  Encountered 1 problem(s) while validating changeset in .versionflow/main/c.md:
  1. Property is required if "excludeFromChangelog" is not "true" at bumpType
```

The same problems as JSON:

```bash
versionflow validate --json
```

```json
{
  "valid": false,
  "problems": [
    {
      "file": ".versionflow/main/b.md",
      "message": "Package \"@vf/docs\" is not included in \"main\" release flow config \"include\" array.",
      "path": "packages"
    },
    {
      "file": ".versionflow/main/b.md",
      "message": "Package \"@vf/ui\" does not exist in the workspace.",
      "path": "packages"
    },
    {
      "file": ".versionflow/main/c.md",
      "message": "Property is required if \"excludeFromChangelog\" is not \"true\"",
      "path": "bumpType"
    }
  ]
}
```

## See also

- [status](/commands/status), which previews the release on a release branch.
- [Changeset file](/reference/changeset-file) for the front-matter rules.
- [Releasing from CI](/guides/releasing-from-ci) for running `validate` on pull requests.
