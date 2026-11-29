---
title: Setup with an agent
description: Let a coding agent set up VersionFlow or migrate from Changesets, with a prompt or the setup skill, and tell agents how to write changesets.
---

# Setup with an agent

A coding agent can set up VersionFlow in a few minutes. It reads these docs, so it follows the same rules a person would. Pick the prompt that fits and paste it into your agent, or use an "Open in" action.

## Set up from scratch

```prompt title="Set up from scratch" actions="claude,cursor,chatgpt"
Set up VersionFlow in this monorepo.

First read https://versionflow.github.io/versionflow/reference/config and https://versionflow.github.io/versionflow/concepts/release-flows. The full docs are in https://versionflow.github.io/versionflow/llms-full.txt.

Detect the package manager and the workspace packages. Ask me about release branches and prereleases if you can't tell. Write .versionflow/config.json, then check it with `versionflow validate` and preview it with `versionflow status` on the release branch. Report what you created.
```

## Migrate from Changesets

The migration prompt is at the top of [Migrating from Changesets](/migrating-from-changesets#let-an-agent-do-it), next to the manual steps and the option mapping it relies on.

## What the agent will do

1. Find the package manager, the workspace packages and any `.changeset/` folder.
2. Ask you about release lines when the repository doesn't make them clear: which branches release, and whether any line is a prerelease.
3. Write `.versionflow/config.json`. For a migration, it also converts pending changesets and prerelease state.
4. Run `versionflow validate`, then `versionflow status` on the release branch.
5. Report what it created and what it could not convert.

## What to check afterwards

- `.versionflow/config.json` has one flow per release line, and every package you publish is in exactly one flow's `include`.
- `versionflow validate` reports no problems.
- `versionflow status` runs on the release branch without problems.
- After a migration, every pending changeset shows up in `status`.
- The agent listed each Changesets option that has no equivalent, and you accept the gaps.
- `git diff` shows only the files you expect.

## Tell agents how to write changesets

Once VersionFlow is set up, paste this block into your repository's `AGENTS.md` or `CLAUDE.md`. It tells any coding agent to create changesets with the CLI instead of writing the files itself.

```md [AGENTS.md]
## Changesets

This repository records changes with VersionFlow. Every change to a package needs a changeset in `.versionflow/`.

- Create changesets with `versionflow changeset`. Do not write the files by hand.
- Pass every answer as a flag, with `--no-interactive`: `--packages`, `--message`, and one of `--preset`, `--bump` with `--label`, or `--exclude-from-changelog`. The presets are in `changePresets` in `.versionflow/config.json`.
- Use `--exclude-from-changelog` for changes that ship nothing, such as tests or CI.
- Write `--message` for the reader of the changelog.
- Run `versionflow validate` afterwards and fix what it reports.
- Docs: https://versionflow.github.io/versionflow/commands/changeset (append `.md` for Markdown).
```

## Install the skills

The prompts and the snippet need no install. If you use Claude Code, the repository also ships a plugin with two skills: a setup skill that runs the same procedure as the prompts, and a changeset skill that records a change by running `versionflow changeset` with flags.

```text
/plugin marketplace add versionflow/versionflow
/plugin install versionflow@versionflow
```

Then ask Claude to set up VersionFlow, to migrate from Changesets, or to add a changeset. The skills are standard `SKILL.md` files at `plugins/versionflow/skills/setup/SKILL.md` and `plugins/versionflow/skills/changeset/SKILL.md`, so other agents that load skills can use them too.
