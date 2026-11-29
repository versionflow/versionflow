---
name: versionflow-changeset
description: Record a change as a VersionFlow changeset by running the versionflow CLI. Use when the user asks to add, write or create a changeset, to record a change for the changelog or a release, or to bump a package version for a change, in a repository with a .versionflow/ folder.
---

# Write a VersionFlow changeset

Record the change on this branch as a changeset by running `versionflow changeset` with flags. Do not write `.versionflow/<flow>/*.md` files by hand. The command picks the right flow folders, splits a change across flows and checks every flag. Do not rely on memory for the flags. Read the docs.

## Docs

- The changeset command: https://versionflow.github.io/versionflow/commands/changeset
- Writing changesets: https://versionflow.github.io/versionflow/guides/writing-changesets
- Changeset files: https://versionflow.github.io/versionflow/reference/changeset-file
- Change presets: https://versionflow.github.io/versionflow/reference/config#change-presets
- Everything in one file: https://versionflow.github.io/versionflow/llms-full.txt

The bare URLs return HTML. To read a page as Markdown, append `.md` to its path, for example `https://versionflow.github.io/versionflow/commands/changeset.md`, or fetch `llms-full.txt`.

If the user gives you another docs URL, such as a local preview server, use it in place of `https://versionflow.github.io/versionflow/`.

## Procedure

1. Read `.versionflow/config.json`. Note each flow's `include` list, its release branches (`releaseBranch` of a stable flow, `stableReleaseBranch` and each stage's `releaseBranch` of a prerelease flow) and the `changePresets`. Read the changeset command page.
2. Pick the packages. Find the release branch this branch started from: of the configured release branches that exist, it is the one with the lowest `git rev-list --count <branch>..HEAD`. List the changed files with `git diff --name-only <branch>...HEAD` and `git status --porcelain`, and map each file to the workspace package that contains it. Keep only packages in some flow's `include`. Name every package whose users see the change. Packages that depend on them are bumped for you, so do not add them for that reason. Ask the user when the scope is unclear.
3. Choose how the change is released. Prefer a change preset whose `description` fits, and pass `--preset <name>`. Without a fitting preset, pass `--bump` and `--label` together. Reuse a label from the presets or from the package's `CHANGELOG.md` headings rather than inventing one. Use `major` only for a breaking change, and confirm it with the user first.
4. A change that ships nothing to users, such as a test, lint, CI or internal refactor change, still gets a changeset. Pass `--exclude-from-changelog`, or a preset with `excludeFromChangelog: true`. It causes no version bump and no changelog entry.
5. Write the summary for the reader of the changelog. It becomes the entry text. Say what changed for a user of the package, not how the code changed. Keep it to one or two sentences, for example `Add a retry option to the client.`
6. Run the command with `--no-interactive`, every flag and `--json`:

   ```bash
   versionflow changeset --no-interactive --packages @acme/sdk,@acme/cli --message "Add a retry option to the client." --preset feature --json
   ```

   `--no-interactive` keeps the command from waiting on a terminal nobody watches. It never prompts when `CI` is set either. Without a prompt it needs `--packages`, `--message`, and one of `--preset`, `--bump` with `--label`, or `--exclude-from-changelog`. Missing or invalid flags are all reported in one error on stderr, the command exits 1 and nothing is written. If `versionflow` is not on the path, run it through the package manager's `exec` command.

7. Read the JSON on stdout. `changesets[].file` is the path of each file written, relative to the repository root. A change that spans two flows writes two files with the same name.
8. Run `versionflow validate`. Fix every problem it reports and run it again until it exits 0.
9. Report the files written. They belong in the same commit or pull request as the change.
