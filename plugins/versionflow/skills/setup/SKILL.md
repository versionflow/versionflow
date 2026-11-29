---
name: versionflow-setup
description: Set up VersionFlow in a monorepo, or migrate a repository from Changesets to VersionFlow. Use when the user asks to set up, install, configure or adopt VersionFlow, to create .versionflow/config.json, or to move from Changesets (.changeset/ folder).
---

# Set up VersionFlow

Write a working `.versionflow/config.json` for this repository, and convert Changesets state when the repository uses Changesets. Do not rely on memory for the config format or the conversion rules. Read the docs.

## Docs

- Config options: https://versionflow.github.io/versionflow/reference/config
- Changeset files: https://versionflow.github.io/versionflow/reference/changeset-file
- Release flows: https://versionflow.github.io/versionflow/concepts/release-flows
- Migrating from Changesets: https://versionflow.github.io/versionflow/migrating-from-changesets
- Everything in one file: https://versionflow.github.io/versionflow/llms-full.txt

The bare URLs return HTML. To read a page as Markdown, append `.md` to its path, for example `https://versionflow.github.io/versionflow/reference/config.md`, or fetch `llms-full.txt`.

If the user gives you another docs URL, such as a local preview server, use it in place of `https://versionflow.github.io/versionflow/`.

## Procedure

1. Detect the repository. Find the package manager, the workspace packages, the current branch and whether `.versionflow/` already exists. Look for a `.changeset/` folder. Changesets v3 keeps `config.json` there, prerelease mode in `.changeset/pre.json` and already released prerelease changesets in `.changeset/pre/`.
2. Read the release flows page and the config reference. If `.changeset/` exists, read the migration page too.
3. Work out the release lines. Infer them from branches, package names and the Changesets config where you can. Ask the user when you can't: which branches release, whether any line is a prerelease, and which packages belong to which line. Ask one question at a time. Name a single stable flow `default`, as `init --yes --release-branch <branch>` does. Otherwise name each flow after what it ships.
4. Create `.versionflow/config.json`. For a single stable flow, run `versionflow init --yes --release-branch <branch>` (install the CLI first, see step 5). For a prerelease flow or several flows, run it and edit the result, or write the file by hand. `init --yes` puts every workspace package in `include`. Remove each package that should not be versioned: packages under Changesets `ignore`, and private packages the user does not want versioned. `validate` does not check this. For a migration, convert `.changeset/config.json`, the pending changesets and any prerelease state as the migration page describes. If the Changesets config has `access: "public"`, add `"publishConfig": { "access": "public" }` to the `package.json` of each public scoped package that lacks it. Do not delete `.changeset/` until the user confirms. `.versionflow/` is tracked in git like the rest of the repository. Do not commit it yourself: leave the commit to the user, after `validate` passes. List private packages in a flow's `include` if they should get versions and changelogs. `private: true` keeps them from being published.
5. Run `versionflow validate`. It checks the config, the flow state and every changeset, including converted ones, on any branch. Fix every problem it reports and run it again until it exits 0. `versionflow validate --json` lists the problems as data. Then run `versionflow status` on the release branch to preview the versions. If `versionflow` is not installed, first add `@versionflow/cli` as a root dev dependency (see [Getting started](https://versionflow.github.io/versionflow/introduction/getting-started)), then run it through the package manager's `exec` command.
6. A prerelease flow has several release branches. Run `status` on each configured branch that exists, with `--flows <flow>` where the other flows are not configured for that branch. If a configured branch, such as `stable`, does not exist yet, tell the user it needs creating.
7. After writing or converting a changeset at any later point, run `versionflow validate` again.
8. Report what changed: files created, files converted, each `package.json` that got `publishConfig.access`, and every Changesets option that has no equivalent. Tell the user what to check, then stop.
