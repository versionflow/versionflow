import { describe, expect, it, vi } from 'vitest';
import type { ReleasePrInputs } from '../../../domain/inputs/index.js';
import { createGitClient } from '../../../effects/git/index.js';
import type { CliRunner } from '../../../shared/types/cli-runner.js';
import type { GitHubClient } from '../../../shared/types/github-client.js';
import type { PullRequest } from '../../../shared/types/pull-request.js';
import { createFakeCli } from '../../../test-support/create-fake-cli.js';
import { createFakeGitHub } from '../../../test-support/create-fake-git-hub.js';
import { createTestRepo } from '../../../test-support/create-test-repo.js';
import { runReleasePr } from '../run-release-pr.js';

type TestRepo = Awaited<ReturnType<typeof createTestRepo>>;

const BRANCH = 'versionflow-release/main';

const INPUTS: ReleasePrInputs = {
  token: 'SECRET-TOKEN',
  baseBranch: 'main',
  branch: BRANCH,
  flows: undefined,
  freeze: false,
  draft: false,
  cut: undefined,
  cli: 'npx --no-install versionflow',
  title: 'Release main',
  commitMessage: 'Release main',
  bodyHeader: undefined,
  bodyFooter: undefined,
  labels: [],
};

const RELEASE = {
  report: {
    hasReleases: true,
    flows: [
      {
        name: 'stable',
        pendingChangesets: [
          {
            file: '.versionflow/stable/one.md',
            packages: ['a'],
            changelogCategoryLabel: 'Features',
            excludeFromChangelog: false,
            message: 'Add a thing',
          },
          {
            file: '.versionflow/stable/quiet.md',
            packages: ['a'],
            excludeFromChangelog: true,
            message: 'Not for the changelog',
          },
        ],
        packagesToRelease: [
          { name: 'a', currentVersion: '1.0.0', newVersion: '1.1.0' },
        ],
      },
    ],
    packageJsonFiles: ['packages/a/package.json'],
    changelogFiles: ['packages/a/CHANGELOG.md'],
    flowStateFiles: ['.versionflow/stable/state.json'],
    removedChangesetFiles: [
      '.versionflow/stable/one.md',
      '.versionflow/stable/quiet.md',
    ],
  },
  writes: {
    'packages/a/package.json': '{"name":"a","version":"1.1.0"}\n',
    'packages/a/CHANGELOG.md': '# a\n\n## 1.1.0\n',
    '.versionflow/stable/state.json': '{"released":1}\n',
  },
  removes: ['.versionflow/stable/one.md', '.versionflow/stable/quiet.md'],
};

const OPEN: PullRequest = {
  number: 7,
  nodeId: 'PR_7',
  url: 'https://github.com/o/r/pull/7',
  draft: false,
  headSha: '',
  title: 'Release main',
  body: '<!-- versionflow:behind:start -->\n<!-- versionflow:behind:end -->\n\nWritten by hand',
  labels: [],
};

/** A repository whose pushed `main` has package `a` at 1.0.0 and two changesets. */
async function createReleasableRepo(): Promise<{
  repo: TestRepo;
  cut: string;
}> {
  const repo = await createTestRepo();
  await repo.write(
    'packages/a/package.json',
    '{"name":"a","version":"1.0.0"}\n',
  );
  await repo.write('.versionflow/stable/one.md', 'one\n');
  await repo.write('.versionflow/stable/quiet.md', 'quiet\n');
  const cut = await repo.commit('feat: a thing');
  await repo.git('push', '-q', 'origin', 'main');
  return { repo, cut };
}

/** Commits `files` on top of `origin/main`, pushes them there and checks the commit out. */
async function pushToMain(
  repo: TestRepo,
  message: string,
  files: Record<string, string>,
): Promise<string> {
  await repo.git('switch', '-q', '--detach', 'origin/main');
  for (const [path, contents] of Object.entries(files)) {
    await repo.write(path, contents);
  }
  const sha = await repo.commit(message);
  await repo.git('push', '-q', 'origin', 'HEAD:refs/heads/main');
  return sha;
}

/** Pushes the release of `cut` to the release branch by hand and checks `cut` out. */
async function pushReleaseBranch(repo: TestRepo, cut: string): Promise<string> {
  await repo.git('switch', '-q', '--detach', cut);
  for (const [path, contents] of Object.entries(RELEASE.writes)) {
    await repo.write(path, contents);
  }
  await repo.git('rm', '-q', ...RELEASE.removes);
  const sha = await repo.commit(`Release main\n\nCut: ${cut}`);
  await repo.git('push', '-q', 'origin', `HEAD:refs/heads/${BRANCH}`);
  await repo.git('switch', '-q', '--detach', cut);
  return sha;
}

function run(
  repo: TestRepo,
  github: GitHubClient,
  options: { inputs?: Partial<ReleasePrInputs>; cli?: CliRunner } = {},
) {
  return runReleasePr({
    inputs: { ...INPUTS, ...options.inputs },
    context: { repository: 'o/r', serverUrl: 'https://github.com' },
    git: createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: 'https://github.com',
    }),
    github,
    cli: options.cli ?? createFakeCli(repo, RELEASE),
  });
}

function readRemote(repo: TestRepo, branch: string): Promise<string> {
  return repo.git(
    '--git-dir',
    repo.remoteDir,
    'for-each-ref',
    '--format=%(objectname)',
    `refs/heads/${branch}`,
  );
}

function methodsOf(github: ReturnType<typeof createFakeGitHub>): string[] {
  return github.calls.map(({ method }) => method);
}

// Each test runs dozens of git commands.
describe('runReleasePr', { timeout: 30_000 }, () => {
  it('opens a release pull request with one commit that holds only the release', async () => {
    const { repo, cut } = await createReleasableRepo();
    await repo.write('stray.log', 'stray\n');
    const github = createFakeGitHub();

    const result = await run(repo, github);

    const head = await readRemote(repo, BRANCH);
    expect(result).toEqual({
      state: 'created',
      failed: false,
      messages: ['Created the release pull request #1.'],
      pullRequest: { number: 1, url: 'https://github.com/o/r/pull/1' },
      headSha: head,
      cutSha: cut,
      hasReleases: true,
      packages: [
        {
          name: 'a',
          flow: 'stable',
          currentVersion: '1.0.0',
          newVersion: '1.1.0',
        },
      ],
    });
    expect(await repo.git('log', '-1', '--format=%P', head)).toBe(cut);
    expect(await repo.git('log', '-1', '--format=%B', head)).toBe(
      `Release main\n\nCut: ${cut}`,
    );
    expect(await repo.git('diff', '--name-status', cut, head)).toBe(
      [
        'D\t.versionflow/stable/one.md',
        'D\t.versionflow/stable/quiet.md',
        'A\t.versionflow/stable/state.json',
        'A\tpackages/a/CHANGELOG.md',
        'M\tpackages/a/package.json',
      ].join('\n'),
    );
    expect(github.calls).toContainEqual({
      method: 'createPullRequest',
      args: [
        {
          head: BRANCH,
          base: 'main',
          title: 'Release main',
          body: expect.stringContaining(
            '- **Features:** Add a thing',
          ) as string,
          draft: false,
        },
      ],
    });
    expect(methodsOf(github)).not.toContain('addLabels');
    expect(github.statuses).toEqual({
      [head]: {
        state: 'success',
        context: 'versionflow/release-pr',
        description: `Current. Cut at ${cut.slice(0, 7)}.`,
      },
    });
  });

  it.each([{ freeze: true }, { draft: true }])(
    'opens a draft with %o',
    async (inputs) => {
      const { repo } = await createReleasableRepo();
      const github = createFakeGitHub();

      const result = await run(repo, github, { inputs });

      expect(result.state).toBe('created');
      expect(github.calls).toContainEqual({
        method: 'createPullRequest',
        args: [expect.objectContaining({ draft: true })],
      });
    },
  );

  it('describes the release since the previous one', async () => {
    const { repo, cut: previousCut } = await createReleasableRepo();
    const previousRelease = 'd'.repeat(40);
    const mergeCommitSha = await pushToMain(repo, 'Release main (#3)', {
      'packages/a/CHANGELOG.md': '# a\n',
    });
    const untracked = await pushToMain(repo, 'chore: tidy', { 'a.txt': 'a\n' });
    const cut = await pushToMain(repo, 'feat: more', {
      '.versionflow/stable/more.md': 'more\n',
    });
    await pushToMain(repo, 'docs: after the cut', { 'b.txt': 'b\n' });
    await repo.git('switch', '-q', '--detach', cut);
    const github = createFakeGitHub({
      merged: [
        {
          number: 3,
          headSha: previousRelease,
          headRef: BRANCH,
          baseRef: 'main',
          mergeCommitSha,
          sameRepository: true,
        },
      ],
      commitMessages: {
        [previousRelease]: `Release main\n\nCut: ${previousCut}`,
      },
    });

    await run(repo, github);

    const pullRequest = await github.findOpenPullRequest({
      head: BRANCH,
      base: 'main',
    });
    expect(pullRequest?.body).toBe(`<!-- versionflow:release-pr:start -->

This pull request is kept by the VersionFlow release action. Merging it releases the packages below.

**Cut:** \`${cut.slice(0, 7)}\` ([changes since the previous release](https://github.com/o/r/compare/${previousCut}...${cut}))

<!-- versionflow:behind:start -->
_1 commit on \`main\` is not in this release._
<!-- versionflow:behind:end -->

| Package | Current | New |
| --- | --- | --- |
| a | 1.0.0 | 1.1.0 |

## Changelog

### a 1.1.0

- **Features:** Add a thing

<details><summary>Commits without a changeset (1)</summary>

- chore: tidy (${untracked.slice(0, 7)})

</details>

<!-- versionflow:release-pr:end -->`);
  });

  it('leaves the branch alone when nothing is new', async () => {
    const { repo, cut } = await createReleasableRepo();
    const github = createFakeGitHub();
    await run(repo, github);
    const head = await readRemote(repo, BRANCH);
    await repo.git('switch', '-q', '--detach', cut);
    // Another author gives the same release commit another sha.
    await repo.git('config', 'user.name', 'Someone Else');
    await repo.git('config', 'user.email', 'else@versionflow.test');
    github.calls.length = 0;

    const result = await run(repo, github);

    expect(result).toMatchObject({
      state: 'unchanged',
      failed: false,
      headSha: head,
      cutSha: cut,
    });
    expect(await repo.git('rev-parse', 'HEAD')).not.toBe(head);
    expect(await readRemote(repo, BRANCH)).toBe(head);
    expect(methodsOf(github)).not.toContain('createPullRequest');
    expect(methodsOf(github)).not.toContain('updatePullRequest');
    expect(github.statuses[head]?.state).toBe('success');
  });

  it('opens a pull request for a branch that is already pushed', async () => {
    const { repo, cut } = await createReleasableRepo();
    const head = await pushReleaseBranch(repo, cut);
    const github = createFakeGitHub();

    const result = await run(repo, github);

    expect(result).toMatchObject({ state: 'created', headSha: head });
    expect(await readRemote(repo, BRANCH)).toBe(head);
  });

  it('replaces the branch when main has a new changeset', async () => {
    const { repo, cut } = await createReleasableRepo();
    const oldHead = await pushReleaseBranch(repo, cut);
    const newCut = await pushToMain(repo, 'fix: more', {
      '.versionflow/stable/two.md': 'two\n',
    });
    const github = createFakeGitHub({ open: { ...OPEN, headSha: oldHead } });

    const result = await run(repo, github, {
      cli: createFakeCli(repo, {
        report: {
          ...RELEASE.report,
          removedChangesetFiles: [
            ...RELEASE.report.removedChangesetFiles,
            '.versionflow/stable/two.md',
          ],
        },
        writes: RELEASE.writes,
        removes: [...RELEASE.removes, '.versionflow/stable/two.md'],
      }),
    });

    const head = await readRemote(repo, BRANCH);
    expect(result).toMatchObject({
      state: 'updated',
      pullRequest: { number: 7 },
      headSha: head,
      cutSha: newCut,
    });
    expect(head).not.toBe(oldHead);
    expect(await repo.git('log', '-1', '--format=%P', head)).toBe(newCut);
    expect(github.calls).toContainEqual({
      method: 'updatePullRequest',
      args: [
        7,
        {
          title: 'Release main',
          body: expect.stringMatching(
            /^<!-- versionflow:release-pr:start -->[^]*Written by hand$/,
          ) as string,
        },
      ],
    });
    expect(methodsOf(github)).not.toContain('createPullRequest');
    expect(methodsOf(github)).not.toContain('markReadyForReview');
    expect(github.statuses[head]?.state).toBe('success');
  });

  it('fails before the push when the description has no room for the release', async () => {
    const { repo, cut } = await createReleasableRepo();
    const head = await pushReleaseBranch(repo, cut);
    await pushToMain(repo, 'docs: more', { 'a.txt': 'a\n' });
    const github = createFakeGitHub({
      open: { ...OPEN, headSha: head, body: 'x'.repeat(65_500) },
    });

    const result = await run(repo, github);

    expect(result).toMatchObject({
      state: undefined,
      failed: true,
      messages: [expect.stringContaining('added to the description by hand')],
    });
    expect(await readRemote(repo, BRANCH)).toBe(head);
    expect(methodsOf(github)).not.toContain('updatePullRequest');
  });

  it('only refreshes the status and the behind count of a frozen pull request', async () => {
    const { repo, cut } = await createReleasableRepo();
    const head = await pushReleaseBranch(repo, cut);
    await pushToMain(repo, 'docs: one', { 'a.txt': 'a\n' });
    await pushToMain(repo, 'docs: two', { 'b.txt': 'b\n' });
    const github = createFakeGitHub({
      open: { ...OPEN, headSha: head, title: 'Renamed by hand' },
    });
    const cli = createFakeCli(repo, RELEASE);
    const version = vi.spyOn(cli, 'version');

    const result = await run(repo, github, { inputs: { freeze: true }, cli });

    expect(result).toMatchObject({
      state: 'frozen',
      failed: false,
      pullRequest: { number: 7 },
      headSha: head,
      cutSha: cut,
      hasReleases: false,
    });
    expect(version).not.toHaveBeenCalled();
    expect(await readRemote(repo, BRANCH)).toBe(head);
    expect(github.statuses[head]?.state).toBe('success');
    expect(github.calls).toContainEqual({
      method: 'updatePullRequest',
      args: [
        7,
        {
          title: 'Renamed by hand',
          body: '<!-- versionflow:behind:start -->\n_2 commits on `main` are not in this release._\n<!-- versionflow:behind:end -->\n\nWritten by hand',
        },
      ],
    });
  });

  it('does not touch the description of a frozen pull request that is not behind', async () => {
    const { repo, cut } = await createReleasableRepo();
    const head = await pushReleaseBranch(repo, cut);
    const github = createFakeGitHub({ open: { ...OPEN, headSha: head } });

    const result = await run(repo, github, { inputs: { freeze: true } });

    expect(result.state).toBe('frozen');
    expect(methodsOf(github)).not.toContain('updatePullRequest');
  });

  it('keeps the description of a frozen pull request when the new count does not fit', async () => {
    const { repo, cut } = await createReleasableRepo();
    const head = await pushReleaseBranch(repo, cut);
    await pushToMain(repo, 'docs: more', { 'a.txt': 'a\n' });
    const github = createFakeGitHub({
      open: { ...OPEN, headSha: head, body: OPEN.body.padEnd(65_536, 'x') },
    });

    const result = await run(repo, github, { inputs: { freeze: true } });

    expect(result).toMatchObject({ state: 'frozen', failed: false });
    expect(github.statuses[head]?.state).toBe('success');
    expect(methodsOf(github)).not.toContain('updatePullRequest');
  });

  it('rebuilds a draft with freeze', async () => {
    const { repo, cut } = await createReleasableRepo();
    const head = await pushReleaseBranch(repo, cut);
    await pushToMain(repo, 'docs: more', { 'a.txt': 'a\n' });
    const github = createFakeGitHub({
      open: { ...OPEN, headSha: head, draft: true },
    });

    const result = await run(repo, github, { inputs: { freeze: true } });

    expect(result.state).toBe('updated');
    expect(methodsOf(github)).not.toContain('markReadyForReview');
  });

  it('fails the status of a frozen pull request whose changeset was edited', async () => {
    const { repo, cut } = await createReleasableRepo();
    const head = await pushReleaseBranch(repo, cut);
    await pushToMain(repo, 'docs: reword', {
      '.versionflow/stable/one.md': 'one, edited\n',
    });
    const github = createFakeGitHub({ open: { ...OPEN, headSha: head } });

    const result = await run(repo, github, { inputs: { freeze: true } });

    expect(result).toMatchObject({ state: 'frozen', failed: false });
    expect(github.statuses[head]).toEqual({
      state: 'failure',
      context: 'versionflow/release-pr',
      description:
        'The changeset .versionflow/stable/one.md changed on the base branch after the cut.',
    });
  });

  it('fails the status of a frozen pull request that main was merged into', async () => {
    const { repo, cut } = await createReleasableRepo();
    await pushReleaseBranch(repo, cut);
    const tip = await pushToMain(repo, 'docs: more', { 'a.txt': 'a\n' });
    await repo.git('switch', '-q', '--detach', `origin/${BRANCH}`);
    await repo.git('merge', '-q', '--no-edit', 'origin/main');
    const head = await repo.git('rev-parse', 'HEAD');
    await repo.git('push', '-q', 'origin', `HEAD:refs/heads/${BRANCH}`);
    await repo.git('switch', '-q', '--detach', tip);
    const github = createFakeGitHub({ open: { ...OPEN, headSha: head } });

    const result = await run(repo, github, { inputs: { freeze: true } });

    expect(result).toMatchObject({
      state: 'frozen',
      headSha: head,
      cutSha: undefined,
    });
    expect(github.statuses[head]).toEqual({
      state: 'failure',
      context: 'versionflow/release-pr',
      description: 'The branch is not a single commit on top of main.',
    });
    expect(methodsOf(github)).not.toContain('updatePullRequest');
  });

  it.each([
    { draft: false, readied: [] },
    {
      draft: true,
      readied: [{ method: 'markReadyForReview', args: ['PR_7'] }],
    },
  ])(
    'rebuilds the pull request at a named cut and leaves it ready (draft: $draft)',
    async ({ draft, readied }) => {
      const { repo, cut: oldCut } = await createReleasableRepo();
      const oldHead = await pushReleaseBranch(repo, oldCut);
      const cut = await pushToMain(repo, 'docs: one', { 'a.txt': 'a\n' });
      await pushToMain(repo, 'docs: two', { 'b.txt': 'b\n' });
      await repo.git('switch', '-q', '--detach', cut);
      const github = createFakeGitHub({
        open: { ...OPEN, headSha: oldHead, draft },
      });

      const result = await run(repo, github, { inputs: { freeze: true, cut } });

      const head = await readRemote(repo, BRANCH);
      expect(result).toMatchObject({
        state: 'updated',
        headSha: head,
        cutSha: cut,
      });
      expect(await repo.git('log', '-1', '--format=%P', head)).toBe(cut);
      expect(
        github.calls.filter(({ method }) => method === 'markReadyForReview'),
      ).toEqual(readied);
    },
  );

  it('opens a ready pull request at a named cut', async () => {
    const { repo, cut } = await createReleasableRepo();
    const github = createFakeGitHub();

    await run(repo, github, { inputs: { freeze: true, cut } });

    expect(github.calls).toContainEqual({
      method: 'createPullRequest',
      args: [expect.objectContaining({ draft: false })],
    });
  });

  it('fails when the named cut is not checked out', async () => {
    const { repo, cut } = await createReleasableRepo();
    await pushToMain(repo, 'docs: more', { 'a.txt': 'a\n' });
    const github = createFakeGitHub();

    const result = await run(repo, github, { inputs: { freeze: true, cut } });

    expect(result).toMatchObject({
      state: undefined,
      failed: true,
      messages: ['The workflow must check out the commit named by `cut`.'],
    });
    expect(await readRemote(repo, BRANCH)).toBe('');
  });

  it('fails when the named cut is not on the base branch', async () => {
    const { repo } = await createReleasableRepo();
    const cut = await repo.commit('never pushed');
    const github = createFakeGitHub();

    const result = await run(repo, github, { inputs: { freeze: true, cut } });

    expect(result).toMatchObject({
      state: undefined,
      failed: true,
      messages: ['The cut is not on main.'],
    });
  });

  it.each([{ freeze: false }, { freeze: true }])(
    'fails before the build when HEAD is not on the base branch with %o',
    async (inputs) => {
      const { repo } = await createReleasableRepo();
      await repo.commit('never pushed');
      const github = createFakeGitHub();
      const cli = createFakeCli(repo, RELEASE);
      const version = vi.spyOn(cli, 'version');

      const result = await run(repo, github, { inputs, cli });

      expect(result).toMatchObject({
        state: undefined,
        failed: true,
        messages: ['The cut is not on main.'],
      });
      expect(version).not.toHaveBeenCalled();
      expect(await readRemote(repo, BRANCH)).toBe('');
      expect(methodsOf(github)).toEqual(['findOpenPullRequest']);
    },
  );

  it('fails when the release of a named cut is out of date', async () => {
    const { repo, cut } = await createReleasableRepo();
    await pushToMain(repo, 'docs: reword', {
      '.versionflow/stable/one.md': 'one, edited\n',
    });
    await repo.git('switch', '-q', '--detach', cut);
    const github = createFakeGitHub();

    const result = await run(repo, github, { inputs: { freeze: true, cut } });

    expect(result).toMatchObject({
      state: undefined,
      failed: true,
      messages: [
        'The changeset .versionflow/stable/one.md changed on the base branch after the cut.',
      ],
    });
    expect(await readRemote(repo, BRANCH)).toBe('');
  });

  it('closes the pull request when nothing is left to release', async () => {
    const { repo, cut } = await createReleasableRepo();
    const head = await pushReleaseBranch(repo, cut);
    const github = createFakeGitHub({ open: { ...OPEN, headSha: head } });

    const result = await run(repo, github, {
      cli: createFakeCli(repo, 'nothing'),
    });

    expect(result).toMatchObject({
      state: 'closed',
      failed: false,
      pullRequest: undefined,
      hasReleases: false,
      packages: [],
    });
    expect(github.calls).toContainEqual({
      method: 'closePullRequest',
      args: [7, 'Nothing is left to release, so this pull request was closed.'],
    });
    expect(await readRemote(repo, BRANCH)).toBe('');
  });

  it('does nothing without a release or a pull request', async () => {
    const { repo } = await createReleasableRepo();
    const github = createFakeGitHub();

    const result = await run(repo, github, {
      cli: createFakeCli(repo, 'nothing'),
    });

    expect(result).toMatchObject({ state: 'none', failed: false });
    expect(methodsOf(github)).toEqual(['findOpenPullRequest']);
  });

  it('fails with the output of a CLI that failed', async () => {
    const { repo } = await createReleasableRepo();
    const github = createFakeGitHub();

    const result = await run(repo, github, {
      cli: {
        ...createFakeCli(repo, 'nothing'),
        version: () => Promise.resolve({ ok: false, output: 'No config' }),
      },
    });

    expect(result).toMatchObject({
      state: undefined,
      failed: true,
      messages: [],
      cliOutput: 'No config',
    });
    expect(await readRemote(repo, BRANCH)).toBe('');
  });

  it('pushes nothing when a release lands on main during the build', async () => {
    const { repo, cut } = await createReleasableRepo();
    const github = createFakeGitHub();
    const cli = createFakeCli(repo, RELEASE);

    const result = await run(repo, github, {
      cli: {
        ...cli,
        async version(input) {
          await pushToMain(repo, 'Release main (#6)', {
            'packages/a/package.json': '{"name":"a","version":"1.0.1"}\n',
          });
          await repo.git('switch', '-q', '-C', 'main', cut);
          return cli.version(input);
        },
      },
    });

    expect(result).toMatchObject({
      state: 'superseded',
      failed: false,
      pullRequest: undefined,
      headSha: undefined,
    });
    expect(await readRemote(repo, BRANCH)).toBe('');
    expect(methodsOf(github)).toEqual(['findOpenPullRequest']);
  });

  it.each(['rebuilt', 'unchanged'])(
    'leaves the pull request alone when its branch moves during the build (%s)',
    async (build) => {
      const { repo, cut } = await createReleasableRepo();
      const head = await pushReleaseBranch(repo, cut);
      if (build === 'rebuilt') {
        await pushToMain(repo, 'docs: more', { 'a.txt': 'a\n' });
      }
      const github = createFakeGitHub({ open: { ...OPEN, headSha: head } });
      const cli = createFakeCli(repo, RELEASE);

      const result = await run(repo, github, {
        cli: {
          ...cli,
          async version(input) {
            await repo.git(
              'push',
              '-q',
              '--force',
              'origin',
              `${cut}:refs/heads/${BRANCH}`,
            );
            return cli.version(input);
          },
        },
      });

      expect(result).toMatchObject({
        state: undefined,
        failed: true,
        messages: [
          'The remote branch "versionflow-release/main" is not at the commit this run read.',
        ],
      });
      expect(await readRemote(repo, BRANCH)).toBe(cut);
      expect(methodsOf(github)).not.toContain('createPullRequest');
      expect(methodsOf(github)).not.toContain('updatePullRequest');
      expect(github.statuses).toEqual({});
    },
  );

  it('adds the labels when it creates and when it updates the pull request', async () => {
    const { repo } = await createReleasableRepo();
    const github = createFakeGitHub();
    const inputs = { labels: ['release'] };
    await run(repo, github, { inputs });
    await pushToMain(repo, 'docs: more', { 'a.txt': 'a\n' });

    const result = await run(repo, github, { inputs });

    expect(result.state).toBe('updated');
    expect(github.calls.filter(({ method }) => method === 'addLabels')).toEqual(
      [
        { method: 'addLabels', args: [1, ['release']] },
        { method: 'addLabels', args: [1, ['release']] },
      ],
    );
  });
});
