# VersionFlow GitHub Actions

Two composite actions that release a repository with VersionFlow:

- `release-pr` runs `versionflow version` on a commit of the base branch and keeps the result in a release pull request.
- `publish` runs `versionflow publish` once that pull request is merged, and pushes the git tags.

These actions are built from [versionflow/versionflow](https://github.com/versionflow/versionflow). Report issues and send contributions there.

The commit the release is built from is the **cut**. The single commit on the release pull request branch, which holds the output of `versionflow version`, is the **release commit**.

## Requirements

- Node 22 or newer on the runner.
- git 2.31 or newer on the runner.
- A checkout with full history (`fetch-depth: 0`). `persist-credentials: false` works: the actions authenticate with their `token` input.
- `@versionflow/cli` as a dev dependency of your repository, installed by the workflow's own install step. The default `cli` input runs the `versionflow` that the install step put in `node_modules`.

The `cli` input is split on whitespace and run without a shell, so it can't contain quoted arguments or paths with spaces. Pass `cli` when the CLI isn't installed in `node_modules`, for example `cli: node path/to/versionflow/dist/index.js`.

## Versions

Reference the actions as `versionflow/action/release-pr@v1` and `versionflow/action/publish@v1`. `@v1` follows the newest `1.x.y` release. A full version, such as `@v1.0.0`, or a commit sha pins one release. Dependabot's `github-actions` ecosystem keeps either kind of reference up to date.

## `release-pr`

Run it on every push to the base branch and on manual runs.

It creates or updates the release pull request, and closes it when nothing is left to release. The release commit holds only the files the CLI reports, and its message carries a `Cut: <sha>` trailer. It uses the configured git identity, or `github-actions[bot]` when there is none.

The action writes the part of the description between two hidden markers, and keeps text added outside them. A description over 65,536 characters loses the commit list first, then the changelog entries.

```yaml
name: Release pull request

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions: {}

concurrency:
  group: versionflow-release-pr-main
  cancel-in-progress: false

jobs:
  release-pr:
    runs-on: ubuntu-latest
    permissions:
      contents: write
      pull-requests: write
      statuses: write
    steps:
      - uses: actions/checkout@v7.0.1
        with:
          ref: main
          fetch-depth: 0
          persist-credentials: false
      - uses: actions/setup-node@v7.1.0
        with:
          node-version: 24
      - run: npm ci
      - uses: versionflow/action/release-pr@v1
```

### Inputs

| Input            | Default                             | Meaning                                                                                                                                                 |
| ---------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `token`          | `github.token`                      | Pushes the release branch, writes the pull request and sets its commit status.                                                                          |
| `base-branch`    | current branch                      | Branch the release pull request targets.                                                                                                                |
| `branch`         | `versionflow-release/<base-branch>` | Head branch of the release pull request.                                                                                                                |
| `flows`          | all flows                           | Comma-separated release flows to version. Give each selection its own `branch`.                                                                         |
| `freeze`         | `false`                             | `true` rebuilds the pull request only while it is a draft, and opens new ones as drafts.                                                                |
| `draft`          | `false`                             | `true` opens a new release pull request as a draft.                                                                                                     |
| `cut`            | none                                | Full sha of the commit to release from; it must be checked out. Rebuilds a frozen pull request and leaves it ready for review. Requires `freeze: true`. |
| `cli`            | `npx --no-install versionflow`      | Command that runs the VersionFlow CLI.                                                                                                                  |
| `title`          | `Release <base-branch>`             | Title of the pull request.                                                                                                                              |
| `commit-message` | the title                           | Subject of the release commit.                                                                                                                          |
| `body-header`    | a short introduction                | Markdown at the top of the description.                                                                                                                 |
| `body-footer`    | none                                | Markdown at the bottom of the description.                                                                                                              |
| `labels`         | none                                | Comma-separated labels to add to the pull request.                                                                                                      |

### Outputs

| Output                | Meaning                                                                                                   |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| `state`               | `created`, `updated`, `unchanged`, `frozen`, `closed`, `none` or `superseded`; empty when the run failed. |
| `pull-request-number` | Number of the release pull request, when one is open.                                                     |
| `pull-request-url`    | URL of the release pull request, when one is open.                                                        |
| `head-sha`            | The release commit.                                                                                       |
| `cut-sha`             | The commit the release was built from.                                                                    |
| `has-releases`        | `true` when the CLI produced a release; `false` for `state: frozen`, where the CLI did not run.           |
| `packages`            | JSON array of `{ name, flow, currentVersion, newVersion }`.                                               |

`superseded` means that the base branch changed during the run in a way that makes the build out of date. The run writes nothing; the run for the newer push builds the release.

With `freeze: true`, a release pull request that is ready for review is left as it is. To rebuild it, convert it back to draft; the change takes effect on the next run.

To release from a chosen commit, set `freeze: true`, add a `cut` input to `workflow_dispatch`, check out `${{ inputs.cut || 'main' }}` and pass `cut: ${{ inputs.cut }}` to the action.

### The `versionflow/release-pr` status

The action sets this commit status on the head of the release pull request:

- **Success** while the pull request is current and its head is one release commit on top of a commit of the base branch. Current means that the consumed changesets, the released package versions and the written flow state files are unchanged on the base branch since the cut.
- **Failure**, with the reason, otherwise.

Only release pull requests get the status, so don't make it a required check.

### Checks on the release pull request

With the default token, GitHub doesn't start the checks of the release pull request on its own. Someone has to select **Approve workflows to run** on the pull request, again after every rebuild. With a GitHub App installation token as `token`, the checks start automatically.

## `publish`

It publishes the checked-out commit, after it has verified that the event and the history allow it, then pushes the git tags. `publish-from` selects the commit:

- `merge-commit` (default): a commit of the base branch, normally the squash commit of the release pull request. Commits that landed after the cut are part of the release.
- `release-commit`: the head of the merged release pull request, which is the base branch at the cut plus the version changes. npm provenance then names the merge commit, not the commit the packages were built from.

The job log shows the CLI's output as it runs, in a collapsed group. The runner does not treat lines in it as workflow commands.

The action pushes only the tags the CLI created in the same run. After a failed tag push, a re-run of the job needs a fresh checkout, which GitHub-hosted runners provide. On a runner that keeps its workspace, push the missing tag by hand.

### Inputs

| Input          | Default                                     | Meaning                                                                   |
| -------------- | ------------------------------------------- | ------------------------------------------------------------------------- |
| `token`        | `github.token`                              | Fetches from the repository, reads its pull requests and pushes the tags. |
| `base-branch`  | base of the pull request, or current branch | Branch the release was merged into.                                       |
| `branch`       | `versionflow-release/<base-branch>`         | Head branch of the release pull request.                                  |
| `flows`        | all flows                                   | Comma-separated release flows to publish.                                 |
| `cli`          | `npx --no-install versionflow`              | Command that runs the VersionFlow CLI.                                    |
| `publish-from` | `merge-commit`                              | `merge-commit` or `release-commit`.                                       |
| `push-tags`    | `true`                                      | `false` leaves the created git tags in the local repository.              |

### Outputs

| Output                | Meaning                                                                                                                                  |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `published`           | `true` when this run published at least one package; `false` when the action refused the commit; empty when the run stopped on an error. |
| `published-packages`  | JSON array of `{ name, version, tag, flow }`; `tag` is the npm dist-tag.                                                                 |
| `tags`                | JSON array of the created git tags that are on the remote.                                                                               |
| `release-commit`      | Head of the release pull request, when it is known.                                                                                      |
| `cut-commit`          | The commit the release was built from, when it is known.                                                                                 |
| `published-commit`    | The commit the packages were published from.                                                                                             |
| `trees-match`         | `true` when the release commit and the merge commit hold the same files, `false` when they differ, empty when that isn't known.          |
| `pull-request-number` | Number of the release pull request, when it is known.                                                                                    |
| `report-file`         | Path of the JSON report the CLI wrote.                                                                                                   |

### Publish from the merge commit

```yaml
name: Publish

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions: {}

concurrency:
  group: versionflow-publish-main
  queue: max

jobs:
  publish:
    if: github.event_name == 'workflow_dispatch' || startsWith(github.event.head_commit.message, 'Release main')
    runs-on: ubuntu-latest
    environment: npm-publish
    permissions:
      contents: write
      pull-requests: read
      id-token: write
    steps:
      - uses: actions/checkout@v7.0.1
        with:
          fetch-depth: 0
          fetch-tags: true
          persist-credentials: false
      - uses: actions/setup-node@v7.1.0
        with:
          node-version: 24
      - run: npm ci
      - uses: versionflow/action/publish@v1
```

The job condition recognizes a release by the message of the pushed commit. Both `title` and `commit-message` of `release-pr` must start with the text in the condition, because the squash commit takes its subject from one of them. The check has limits:

- If someone edits the message while merging, nothing starts the publish. Start the workflow by hand.
- Another pull request with a matching title starts a publish run too. That run publishes only versions that are missing from the registry.

### Publish from the release commit

Use this together with `freeze: true` on `release-pr`.

```yaml
name: Publish

on:
  pull_request_target:
    types: [closed]
  workflow_dispatch:
    inputs:
      release-commit:
        description: Head of the merged release pull request
        required: true

permissions: {}

concurrency:
  group: versionflow-publish-main
  queue: max

jobs:
  publish:
    if: >-
      github.event_name == 'workflow_dispatch' ||
      (github.event.pull_request.merged &&
      github.event.pull_request.head.ref == 'versionflow-release/main' &&
      github.event.pull_request.head.repo.full_name == github.repository)
    runs-on: ubuntu-latest
    environment: npm-publish
    permissions:
      contents: write
      pull-requests: read
      id-token: write
    steps:
      - uses: actions/checkout@v7.0.1
        with:
          ref: ${{ github.event.pull_request.head.sha || inputs.release-commit }}
          fetch-depth: 0
          fetch-tags: true
          persist-credentials: false
      - uses: actions/setup-node@v7.1.0
        with:
          node-version: 24
      - run: npm ci
      - uses: versionflow/action/publish@v1
        with:
          publish-from: release-commit
```

The trigger is `pull_request_target` because an environment limited to the base branch refuses a `pull_request` run. It runs with publishing rights, so keep the job condition: only a merged release pull request from the same repository may reach the checkout.

## Repository settings

For both publish workflows:

- An environment for publishing, such as `npm-publish`, limited to the base branch.
- npm trusted publishing for the publish workflow file and that environment. The first publish of a new package can't use trusted publishing.
- If a ruleset protects tags, it has to let the publish job create release tags (`*@*`).

For `release-pr` with the default token:

- Allow GitHub Actions to create pull requests (**Settings**, **Actions**, **General**).

For `release-pr` with a GitHub App:

- Install the App with write access to contents, pull requests and commit statuses.
- Keep the App's private key in an environment limited to the base branch.

With `publish-from: release-commit`, also add a ruleset that lets only the App push `versionflow-release/**`, so that nothing else changes what gets published. A rule that restricts deletions also stops GitHub from deleting the branch after the merge.
