---
title: Releasing from CI
description: Run validate, version and publish from a CI pipeline, push the git tags and publish with trusted publishing.
---

# Releasing from CI

Every VersionFlow command runs without a terminal, so a pipeline can check changesets on pull requests and publish from the release branch. This guide covers the checks, the git tags and npm credentials.

## Check changesets on pull requests

Run [`validate`](/commands/validate) on every pull request. It checks the config and every changeset on any branch, so a malformed changeset or a package that is missing from a flow fails the pull request instead of the release. It exits 1 on any problem.

```bash
versionflow validate
```

Add `--json` to read the problems from a script.

## Releasing

A release is two commands on a release branch:

1. `versionflow version` bumps the versions and writes the changelogs. Commit the result. Run it locally or in a job that opens a pull request with the changes.
2. `versionflow publish --yes` publishes the versions in `package.json`. It skips versions that are already on the registry, so it can run on every push to the release branch.

Most CI providers set the `CI` environment variable, which turns prompts off. [Without a terminal](/reference/exit-codes#without-a-terminal) has the exact rule. See [version](/commands/version), [publish](/commands/publish) and [publish-snapshot](/commands/publish-snapshot) for the flags a pipeline needs. Each command's `--help` ends with examples of its non-interactive form.

## Pushing git tags

`publish` creates git tags locally and never pushes them. See [Git tags](/concepts/publishing#git-tags). Push them in a step after `publish`.

Fetch the existing tags before you publish. A shallow checkout without tags hides the tags that already exist, so `publish` creates them again for versions that are already released, and pushing those tags fails. With `actions/checkout`, set `fetch-tags: true` or `fetch-depth: 0`.

To push exactly the tags the run created, read them from the report file:

```bash
versionflow publish --yes --report-file report.json
for tag in $(jq -r '.gitTags[] | select(.outcome == "created") | .name' report.json); do
  git push origin "refs/tags/$tag"
done
```

On GitHub Actions, pushing tags needs the `contents: write` permission. Grant it only on the job that pushes them.

`git push origin --tags` also works, but it pushes every local tag. The tags are lightweight, so `git push --follow-tags` does not push them. `--follow-tags` only pushes annotated tags.

`publish` does not create GitHub releases. Create them in your own step from the created tags.

## Publishing with trusted publishing (OIDC)

[Trusted publishing](https://docs.npmjs.com/trusted-publishers) lets a CI job publish to npmjs.com without a stored token. The registry trusts a short-lived OIDC token that the CI provider issues for one workflow. npm recommends it for publishing from CI.

VersionFlow does not authenticate on its own. See [Prerequisites](/concepts/publishing#prerequisites). `publish` and `publish-snapshot` run the package manager's publish command for each package, and the CI provider's OIDC variables reach it unchanged. So trusted publishing works the way it does for the package manager itself.

::: warning Not covered by VersionFlow's tests
VersionFlow's tests run against a local registry, which cannot check OIDC. The token exchange with npmjs.com is the package manager's, and VersionFlow's test suite does not cover it.
:::

### Requirements

npm sets these requirements. Check [npm's documentation](https://docs.npmjs.com/trusted-publishers) for the current list.

- A trusted publisher configured on npmjs.com for each package, naming your repository and workflow file. A new trusted publisher expires if its first publish does not succeed within 2 days.
- A supported CI provider: GitHub Actions on GitHub-hosted runners, GitLab CI/CD on GitLab.com shared runners, or CircleCI cloud. Self-hosted runners are not supported.
- npm CLI 11.5.1 or later and Node.js 22.14.0 or later on the runner.
- On GitHub Actions, the `id-token: write` permission.
- With pnpm, a recent npm on the runner too. pnpm hands the OIDC token exchange to the npm CLI. With an older npm, publishes have been [reported](https://github.com/indexzero/vlurp/pull/18) to go out unauthenticated or to fail. Run `npm install -g npm@latest` before publishing.

### GitHub Actions example

A minimal workflow that publishes from `main` in a pnpm repository:

```yaml
name: Publish

on:
  push:
    branches: [main]

permissions:
  contents: read
  id-token: write

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-tags: true
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: pnpm
          registry-url: https://registry.npmjs.org
      # pnpm uses the npm CLI for the OIDC token exchange.
      - run: npm install -g npm@latest
      - run: pnpm install --frozen-lockfile
      - run: pnpm build
      - run: pnpm exec versionflow publish --yes
```

The example does not push git tags. If you add the step from [Pushing git tags](#pushing-git-tags), change `contents: read` to `contents: write` for this job.

Run `publish` only from a workflow that your release branches trigger, never from a `pull_request` or `pull_request_target` workflow. Those run code from a pull request that nobody has reviewed yet, in a job that can publish your packages.

For an npm repository, drop the pnpm steps and use `npm ci`, `npm run build` and `npx @versionflow/cli publish --yes`. Keep the npm upgrade unless the runner's npm is already 11.5.1 or later.

### Provenance

With trusted publishing from GitHub Actions or GitLab CI/CD, npm adds [provenance](https://docs.npmjs.com/generating-provenance-statements) automatically when the repository and the package are public. You do not need `--provenance`. Publishes from CircleCI or from private repositories get no provenance.

To turn it off, set `provenance=false` in `.npmrc` or `"provenance": false` in the package's `publishConfig`.

### Staged publishing

VersionFlow does not support npm's staged publishing (`npm stage publish`). It always publishes directly. If a package's trusted publisher only allows staged publishes, the registry rejects `versionflow publish`.

## Yarn Berry credentials

Yarn Berry takes its token from its own settings. See [Yarn Berry and Yarn classic](/concepts/publishing#yarn-berry-and-yarn-classic). In a pipeline, pass it in the environment:

```bash
YARN_NPM_AUTH_TOKEN=<token> versionflow publish --yes
```

Yarn 4.10 and later can publish with npm trusted publishing (OIDC) on GitHub Actions, GitLab CI and CircleCI when no token is configured. Provenance is opt-in in Yarn: set `npmPublishProvenance: true` in `.yarnrc.yml` or `"provenance": true` in `publishConfig`.
