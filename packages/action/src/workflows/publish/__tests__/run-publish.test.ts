import { describe, expect, it, vi } from 'vitest';
import type { PublishInputs } from '../../../domain/inputs/index.js';
import { createGitClient } from '../../../effects/git/index.js';
import type { CliRunner } from '../../../shared/types/cli-runner.js';
import type { GitHubClient } from '../../../shared/types/github-client.js';
import type { MergedPullRequest } from '../../../shared/types/merged-pull-request.js';
import type { PublishEvent } from '../../../shared/types/publish-event.js';
import type { PublishReport } from '../../../shared/types/publish-report.js';
import { createFakeCli } from '../../../test-support/create-fake-cli.js';
import { createFakeGitHub } from '../../../test-support/create-fake-git-hub.js';
import { createTestRepo } from '../../../test-support/create-test-repo.js';
import { runPublish } from '../run-publish.js';

type TestRepo = Awaited<ReturnType<typeof createTestRepo>>;

const BRANCH = 'versionflow-release/main';
const TAG = 'a@1.1.0';
const REPORT_FILE = '/tmp/versionflow-publish-report.json';

const INPUTS: PublishInputs = {
  token: 'SECRET-TOKEN',
  baseBranch: 'main',
  branch: BRANCH,
  flows: ['stable'],
  cli: 'npx --no-install versionflow',
  publishFrom: 'merge-commit',
  pushTags: true,
};

const REPORT: PublishReport = {
  success: true,
  packages: [
    {
      name: 'a',
      flow: 'stable',
      version: '1.1.0',
      tag: 'latest',
      outcome: 'published',
    },
    {
      name: 'b',
      flow: 'stable',
      version: '1.0.0',
      outcome: 'alreadyPublished',
    },
  ],
  gitTags: [
    { name: TAG, commit: '', outcome: 'created' },
    { name: 'b@1.0.0', commit: '', outcome: 'alreadyExists' },
  ],
};

/**
 * A repository whose release of `cut` was squashed into the pushed `main`, with
 * `lateFiles` landing between the cut and the merge. The squash commit is
 * checked out.
 */
async function createMergedRelease(
  lateFiles: Record<string, string> = {},
): Promise<{
  repo: TestRepo;
  cut: string;
  release: string;
  squash: string;
  pull: MergedPullRequest;
}> {
  const repo = await createTestRepo();
  await repo.write('package.json', '{"version":"1.0.0"}\n');
  const cut = await repo.commit('feat: a thing');

  await repo.git('switch', '-q', '-c', BRANCH);
  await repo.write('package.json', '{"version":"1.1.0"}\n');
  const release = await repo.commit(`Release main\n\nCut: ${cut}`);
  await repo.git('push', '-q', 'origin', BRANCH);

  await repo.git('switch', '-q', 'main');
  for (const [path, contents] of Object.entries(lateFiles)) {
    await repo.write(path, contents);
    await repo.commit(`docs: ${path}`);
  }
  await repo.write('package.json', '{"version":"1.1.0"}\n');
  const squash = await repo.commit('Release main (#7)');
  await repo.git('push', '-q', 'origin', 'main');
  await repo.git('switch', '-q', '--detach');

  return {
    repo,
    cut,
    release,
    squash,
    pull: {
      number: 7,
      headSha: release,
      headRef: BRANCH,
      baseRef: 'main',
      mergeCommitSha: squash,
      sameRepository: true,
    },
  };
}

async function run(
  repo: TestRepo,
  options: {
    inputs?: Partial<PublishInputs>;
    event?: PublishEvent;
    github?: GitHubClient;
    report?: PublishReport;
    cli?: CliRunner;
  } = {},
) {
  const cli =
    options.cli ?? createFakeCli(repo, 'nothing', options.report ?? REPORT);
  const publish = vi.spyOn(cli, 'publish');
  const result = await runPublish({
    inputs: { ...INPUTS, ...options.inputs },
    event: options.event ?? { name: 'push' },
    reportFile: REPORT_FILE,
    git: createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: 'https://github.com',
    }),
    github: options.github ?? createFakeGitHub(),
    cli,
  });
  return { result, publish };
}

/** Every tag on the remote, as `<sha> <name>` lines. */
function readRemoteTags(repo: TestRepo): Promise<string> {
  return repo.git(
    '--git-dir',
    repo.remoteDir,
    'for-each-ref',
    '--format=%(objectname) %(refname:short)',
    'refs/tags',
  );
}

// Each test runs dozens of git commands.
describe('runPublish', { timeout: 30_000 }, () => {
  it('publishes the merge commit and pushes the created tags', async () => {
    const { repo, cut, release, squash, pull } = await createMergedRelease();

    const { result, publish } = await run(repo, {
      github: createFakeGitHub({ merged: [pull] }),
    });

    expect(result).toEqual({
      failed: false,
      messages: ['Published a@1.1.0.', `Pushed the tag ${TAG}.`],
      published: true,
      publishedPackages: [
        { name: 'a', version: '1.1.0', tag: 'latest', flow: 'stable' },
      ],
      pushedTags: [TAG],
      publishedCommit: squash,
      releaseCommit: release,
      cutCommit: cut,
      treesMatch: true,
      pullRequestNumber: 7,
      reportFile: REPORT_FILE,
    });
    expect(publish).toHaveBeenCalledExactlyOnceWith({
      flows: ['stable'],
      reportFile: REPORT_FILE,
    });
    expect(await repo.git('branch', '--show-current')).toBe('main');
    expect(await readRemoteTags(repo)).toBe(`${squash} ${TAG}`);
  });

  it('says when main moved between the cut and the merge', async () => {
    const { repo, cut, pull } = await createMergedRelease({ 'a.txt': 'a\n' });

    const { result } = await run(repo, {
      github: createFakeGitHub({ merged: [pull] }),
    });

    expect(result).toMatchObject({
      failed: false,
      treesMatch: false,
      cutCommit: cut,
    });
    expect(result.messages).toContain(
      'Warning: the release commit and the merge commit of pull request #7 do not hold the same files.',
    );
  });

  it('publishes without the pull request when the lookup finds none', async () => {
    const { repo, squash } = await createMergedRelease();

    const { result } = await run(repo);

    expect(result).toMatchObject({
      failed: false,
      published: true,
      publishedCommit: squash,
      releaseCommit: undefined,
      cutCommit: undefined,
      treesMatch: undefined,
      pullRequestNumber: undefined,
    });
  });

  it('ignores a merged pull request that is not the release pull request', async () => {
    const { repo, pull } = await createMergedRelease();

    const { result } = await run(repo, {
      github: createFakeGitHub({ merged: [{ ...pull, headRef: 'feature' }] }),
    });

    expect(result).toMatchObject({
      failed: false,
      releaseCommit: undefined,
      treesMatch: undefined,
      pullRequestNumber: undefined,
    });
  });

  it('keeps the result of the publish when the lookup fails', async () => {
    const { repo } = await createMergedRelease();
    const github = createFakeGitHub();
    vi.spyOn(github, 'findMergedPullRequestForCommit').mockRejectedValue(
      new Error('GitHub API 502'),
    );

    const { result } = await run(repo, { github });

    expect(result).toMatchObject({
      failed: false,
      published: true,
      pushedTags: [TAG],
      treesMatch: undefined,
    });
    expect(result.messages).toContain(
      'Warning: could not compare the release commit with the merge commit: GitHub API 502',
    );
  });

  it('refuses a commit that is not on the base branch', async () => {
    const { repo, release } = await createMergedRelease();
    await repo.git('switch', '-q', '--detach', release);

    const { result, publish } = await run(repo);

    expect(result).toMatchObject({
      failed: true,
      messages: ['The commit to publish is not on main.'],
      published: false,
      publishedCommit: undefined,
      reportFile: undefined,
    });
    expect(publish).not.toHaveBeenCalled();
  });

  it('refuses an event that does not name the checked-out commit', async () => {
    const { repo, pull } = await createMergedRelease();

    const { result, publish } = await run(repo, {
      inputs: { publishFrom: 'release-commit' },
      event: {
        name: 'pull_request_target',
        action: 'closed',
        merged: true,
        ...pull,
      },
    });

    expect(result).toMatchObject({
      failed: true,
      messages: ['The checked-out commit is not the head of pull request #7.'],
    });
    expect(publish).not.toHaveBeenCalled();
  });

  it('publishes the release commit of a merged pull request', async () => {
    const { repo, cut, release, pull } = await createMergedRelease({
      'a.txt': 'a\n',
    });
    await repo.git('switch', '-q', '--detach', release);

    const { result } = await run(repo, {
      inputs: { publishFrom: 'release-commit' },
      event: {
        name: 'pull_request_target',
        action: 'closed',
        merged: true,
        ...pull,
      },
    });

    expect(result).toMatchObject({
      failed: false,
      publishedCommit: release,
      releaseCommit: release,
      cutCommit: cut,
      treesMatch: false,
      pullRequestNumber: 7,
    });
    expect(await readRemoteTags(repo)).toBe(`${release} ${TAG}`);
  });

  it('publishes the release commit of a manual run', async () => {
    const { repo, release, pull } = await createMergedRelease();
    await repo.git('switch', '-q', '--detach', release);

    const { result } = await run(repo, {
      inputs: { publishFrom: 'release-commit' },
      event: { name: 'workflow_dispatch' },
      github: createFakeGitHub({ merged: [pull] }),
    });

    expect(result).toMatchObject({
      failed: false,
      publishedCommit: release,
      treesMatch: true,
      pullRequestNumber: 7,
    });
  });

  it('refuses a manual run on a commit that is the head of no merged pull request', async () => {
    const { repo, pull } = await createMergedRelease();

    // The squash commit is checked out: the lookup finds its pull request.
    const { result, publish } = await run(repo, {
      inputs: { publishFrom: 'release-commit' },
      event: { name: 'workflow_dispatch' },
      github: createFakeGitHub({ merged: [pull] }),
    });

    expect(result).toMatchObject({
      failed: true,
      messages: ['No merged release pull request has this commit as its head.'],
    });
    expect(publish).not.toHaveBeenCalled();
  });

  it('applies the pull request checks to a manual run', async () => {
    const { repo, release, pull } = await createMergedRelease();
    await repo.git('switch', '-q', '--detach', release);

    const { result, publish } = await run(repo, {
      inputs: { publishFrom: 'release-commit' },
      event: { name: 'workflow_dispatch' },
      github: createFakeGitHub({
        merged: [{ ...pull, sameRepository: false }],
      }),
    });

    expect(result).toMatchObject({
      failed: true,
      messages: ['Pull request #7 comes from another repository.'],
    });
    expect(publish).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'with two parents', git: ['merge', '-q', '--no-ff', 'main'] },
    {
      name: 'on top of a commit that is not on main',
      git: ['commit', '-q', '--allow-empty', '-m', 'by hand'],
    },
  ])('refuses a release commit $name', async ({ git }) => {
    const { repo, release, pull } = await createMergedRelease({
      'a.txt': 'a\n',
    });
    await repo.git('switch', '-q', '--detach', release);
    await repo.git(...git);
    const headSha = await repo.git('rev-parse', 'HEAD');

    const { result, publish } = await run(repo, {
      inputs: { publishFrom: 'release-commit' },
      event: {
        name: 'pull_request_target',
        action: 'closed',
        merged: true,
        ...pull,
        headSha,
      },
    });

    expect(result).toMatchObject({
      failed: true,
      messages: ['The release commit is not a single commit on top of main.'],
    });
    expect(publish).not.toHaveBeenCalled();
  });

  it('pushes the created tags of a publish that failed', async () => {
    const { repo, squash } = await createMergedRelease();

    const { result } = await run(repo, {
      report: { ...REPORT, success: false },
    });

    expect(result).toMatchObject({
      failed: true,
      published: true,
      pushedTags: [TAG],
      reportFile: REPORT_FILE,
    });
    expect(result.messages).not.toContain('The fake CLI failed.');
    expect(result.cliOutput).toBe('The fake CLI failed.');
    expect(await readRemoteTags(repo)).toBe(`${squash} ${TAG}`);
  });

  it('fails when the CLI wrote no report', async () => {
    const { repo, squash } = await createMergedRelease();

    const { result } = await run(repo, {
      cli: {
        ...createFakeCli(repo, 'nothing'),
        publish: () =>
          Promise.resolve({ exitCode: 0, report: undefined, output: 'Hello.' }),
      },
    });

    expect(result).toMatchObject({
      failed: true,
      messages: ['The CLI wrote no publish report that can be read.'],
      cliOutput: 'Hello.',
      published: false,
      pushedTags: [],
      publishedCommit: squash,
      reportFile: undefined,
    });
  });

  it('leaves the tags local with `push-tags: false`', async () => {
    const { repo } = await createMergedRelease();

    const { result } = await run(repo, { inputs: { pushTags: false } });

    expect(result).toMatchObject({ failed: false, pushedTags: [] });
    expect(await readRemoteTags(repo)).toBe('');
  });

  it('accepts a tag that is already on the remote at the same commit', async () => {
    const { repo, squash } = await createMergedRelease();
    await repo.git('push', '-q', 'origin', `HEAD:refs/tags/${TAG}`);

    const { result } = await run(repo);

    expect(result).toMatchObject({ failed: false, pushedTags: [TAG] });
    expect(await readRemoteTags(repo)).toBe(`${squash} ${TAG}`);
  });

  it('fails on a tag that is on the remote at another commit', async () => {
    const { repo, cut } = await createMergedRelease();
    await repo.git('push', '-q', 'origin', `${cut}:refs/tags/${TAG}`);

    const { result } = await run(repo);

    expect(result).toMatchObject({
      failed: true,
      published: true,
      pushedTags: [],
    });
    expect(result.messages).toContain(
      `Could not push the tag ${TAG}: The tag already exists on the remote at another commit.`,
    );
    expect(await readRemoteTags(repo)).toBe(`${cut} ${TAG}`);
  });
});
