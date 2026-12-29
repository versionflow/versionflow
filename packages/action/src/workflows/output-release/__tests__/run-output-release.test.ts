import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyFile } from '../../../effects/fs/index.js';
import { createGitClient } from '../../../effects/git/index.js';
import { createTestRepo } from '../../../test-support/create-test-repo.js';
import type { GitClient } from '../../../shared/types/git-client.js';
import { runOutputRelease } from '../run-output-release.js';

type TestRepo = Awaited<ReturnType<typeof createTestRepo>>;

const SOURCE_REPOSITORY_URL = 'https://github.test/acme/widgets';

/** The files of the source checkout, by their path from its root. */
const SOURCE_FILES: Record<string, string> = {
  LICENSE: 'MIT\n',
  'packages/action/README.md': '# Action\n',
  'packages/action/CHANGELOG.md': '# Changelog\n',
  'packages/action/output/SECURITY.md': '# Security\n',
  'packages/action/release-pr/action.yml': 'name: release-pr\n',
  'packages/action/publish/action.yml': 'name: publish\n',
  'packages/action/dist/release-pr.mjs': 'releasePr();\n',
  'packages/action/dist/publish.mjs': 'publish();\n',
  'packages/action/dist/THIRD-PARTY-LICENSES.txt': 'None.\n',
};

/** The same files as the output repository holds them. */
const OUTPUT_TREE: Record<string, string> = {
  LICENSE: 'MIT\n',
  'README.md': '# Action\n',
  'CHANGELOG.md': '# Changelog\n',
  'SECURITY.md': '# Security\n',
  'release-pr/action.yml': 'name: release-pr\n',
  'publish/action.yml': 'name: publish\n',
  'dist/release-pr.mjs': 'releasePr();\n',
  'dist/publish.mjs': 'publish();\n',
  'dist/THIRD-PARTY-LICENSES.txt': 'None.\n',
};

const OUTPUT_PATHS = [
  'CHANGELOG.md',
  'LICENSE',
  'README.md',
  'SECURITY.md',
  'dist/THIRD-PARTY-LICENSES.txt',
  'dist/publish.mjs',
  'dist/release-pr.mjs',
  'publish/action.yml',
  'release-pr/action.yml',
];

/**
 * Builds the fixture: a source repository holding `SOURCE_FILES` in one commit
 * tagged `@versionflow/action@<version>`, and an output test repository whose
 * bare remote is the output repository, with an empty directory for the run.
 */
async function createFixture(version: string): Promise<{
  source: TestRepo;
  sourceCommit: string;
  output: TestRepo;
  outputDirectory: string;
}> {
  const source = await createTestRepo();
  for (const [file, contents] of Object.entries(SOURCE_FILES)) {
    await source.write(file, contents);
  }
  const sourceCommit = await source.commit('feat: the action');
  await source.git('tag', `@versionflow/action@${version}`);

  const output = await createTestRepo();
  const outputDirectory = path.join(path.dirname(output.dir), 'release');
  await mkdir(outputDirectory);
  return { source, sourceCommit, output, outputDirectory };
}

/**
 * Runs the workflow on a fixture of `createFixture`, with the output client
 * passed through `wrapOutput` when given.
 */
function run(
  fixture: { source: TestRepo; output: TestRepo; outputDirectory: string },
  options: { mode: 'plan' | 'apply'; version: string },
  wrapOutput: (client: GitClient) => GitClient = (client) => client,
) {
  const sourceClient = createGitClient({
    cwd: fixture.source.dir,
    token: undefined,
    serverUrl: 'https://github.test',
  });
  return runOutputRelease({
    ...options,
    packageName: '@versionflow/action',
    outputUrl: fixture.output.remoteDir,
    sourceRepositoryUrl: SOURCE_REPOSITORY_URL,
    packageDirectory: path.join(fixture.source.dir, 'packages/action'),
    outputDirectory: fixture.outputDirectory,
    workspace: sourceClient,
    source: sourceClient,
    output: wrapOutput(
      createGitClient({
        cwd: fixture.outputDirectory,
        token: undefined,
        serverUrl: 'https://github.test',
      }),
    ),
    copyFile,
  });
}

// Each test runs dozens of git commands.
describe('runOutputRelease', { timeout: 30_000 }, () => {
  it('releases the first version into an empty repository', async () => {
    const fixture = await createFixture('1.0.0');
    const { output, sourceCommit } = fixture;
    const remote = (...args: string[]) =>
      output.git('--git-dir', output.remoteDir, ...args);

    const result = await run(fixture, { mode: 'apply', version: '1.0.0' });

    const main = await remote('rev-parse', 'main');
    expect(result).toEqual({
      failed: false,
      state: 'release',
      version: '1.0.0',
      sourceCommit,
      messages: [
        `Released v1.0.0 from ${sourceCommit}.`,
        'Moved v1 to v1.0.0.',
      ],
      warnings: [],
    });
    expect(await remote('rev-list', '--count', 'main')).toBe('1');
    expect(
      (await remote('ls-tree', '-r', '--name-only', 'main')).split('\n'),
    ).toEqual(OUTPUT_PATHS);
    expect(await remote('log', '-1', '--format=%B--end', 'main')).toBe(
      `v1.0.0\n\nSource: https://github.test/acme/widgets/commit/${sourceCommit}\n--end`,
    );
    expect(await remote('rev-parse', 'v1.0.0^{commit}')).toBe(main);
    expect(await remote('rev-parse', 'v1^{commit}')).toBe(main);
  });

  it('releases a second version on top of the first and drops files the output no longer holds', async () => {
    const fixture = await createFixture('1.1.0');
    const { output, sourceCommit } = fixture;
    const remote = (...args: string[]) =>
      output.git('--git-dir', output.remoteDir, ...args);
    await output.write('README.md', '# Action\n');
    await output.write('old.txt', 'old\n');
    const first = await output.commit('v1.0.0');
    await output.git('tag', 'v1.0.0');
    await output.git('tag', 'v1');
    await output.git('push', '-q', 'origin', 'main', 'v1.0.0', 'v1');

    const result = await run(fixture, { mode: 'apply', version: '1.1.0' });

    const main = await remote('rev-parse', 'main');
    expect(result).toEqual({
      failed: false,
      state: 'release',
      version: '1.1.0',
      sourceCommit,
      messages: [
        `Released v1.1.0 from ${sourceCommit}.`,
        'Moved v1 to v1.1.0.',
      ],
      warnings: [],
    });
    expect(await remote('rev-parse', 'main^')).toBe(first);
    expect(
      (await remote('ls-tree', '-r', '--name-only', 'main')).split('\n'),
    ).toEqual(OUTPUT_PATHS);
    expect(await remote('rev-parse', 'v1.1.0^{commit}')).toBe(main);
    expect(await remote('rev-parse', 'v1^{commit}')).toBe(main);
    expect(await remote('rev-parse', 'v1.0.0^{commit}')).toBe(first);
  });

  it('tags a commit of its own when an earlier run pushed the commit and not the tag', async () => {
    const fixture = await createFixture('1.0.0');
    const { output, sourceCommit } = fixture;
    const remote = (...args: string[]) =>
      output.git('--git-dir', output.remoteDir, ...args);
    for (const [file, contents] of Object.entries(OUTPUT_TREE)) {
      await output.write(file, contents);
    }
    const earlier = await output.commit('v1.0.0');
    await output.git('push', '-q', 'origin', 'main');

    const result = await run(fixture, { mode: 'apply', version: '1.0.0' });

    const main = await remote('rev-parse', 'main');
    expect(result).toMatchObject({
      failed: false,
      state: 'release',
      sourceCommit,
    });
    expect(await remote('rev-parse', 'main^')).toBe(earlier);
    expect(await remote('rev-parse', 'main^{tree}')).toBe(
      await remote('rev-parse', 'main^^{tree}'),
    );
    expect(await remote('rev-parse', 'v1.0.0^{commit}')).toBe(main);
    expect(await remote('rev-parse', 'v1^{commit}')).toBe(main);
  });

  it('fails and tags nothing when the output branch moved after it was read', async () => {
    const fixture = await createFixture('1.0.0');
    const { output, sourceCommit } = fixture;
    const remote = (...args: string[]) =>
      output.git('--git-dir', output.remoteDir, ...args);
    await output.write('README.md', '# Action\n');
    await output.commit('earlier');
    await output.git('push', '-q', 'origin', 'main');
    let other = '';

    const result = await run(
      fixture,
      { mode: 'apply', version: '1.0.0' },
      (client) => ({
        ...client,
        fetchBranch: async (branch) => {
          const sha = await client.fetchBranch(branch);
          await output.write('other.txt', 'other\n');
          other = await output.commit('other');
          await output.git('push', '-q', 'origin', 'main');
          return sha;
        },
      }),
    );

    expect(result).toEqual({
      failed: true,
      state: 'release',
      version: '1.0.0',
      sourceCommit,
      messages: [
        'The remote branch "main" is not at the commit this run read.',
      ],
      warnings: [],
    });
    expect(await remote('tag', '--list')).toBe('');
    expect(await remote('rev-parse', 'main')).toBe(other);
  });

  it('releases nothing for 0.0.0', async () => {
    const fixture = await createFixture('0.0.0');
    const { output } = fixture;

    const result = await run(fixture, { mode: 'apply', version: '0.0.0' });

    expect(result).toEqual({
      failed: false,
      state: 'skip',
      version: '0.0.0',
      sourceCommit: undefined,
      messages: [],
      warnings: ['Version 0.0.0 is not a release.'],
    });
    expect(await output.git('ls-remote', output.remoteDir)).toBe('');
  });

  it('releases nothing for a version older than the newest one', async () => {
    const fixture = await createFixture('1.1.0');
    const { output } = fixture;
    await output.write('README.md', '# Action\n');
    await output.commit('v1.2.0');
    await output.git('tag', 'v1.2.0');
    await output.git('push', '-q', 'origin', 'main', 'v1.2.0');
    const before = await output.git('ls-remote', output.remoteDir);

    const result = await run(fixture, { mode: 'apply', version: '1.1.0' });

    expect(result).toEqual({
      failed: false,
      state: 'skip',
      version: '1.1.0',
      sourceCommit: undefined,
      messages: [],
      warnings: ['v1.1.0 is older than v1.2.0, which is already released.'],
    });
    expect(await output.git('ls-remote', output.remoteDir)).toBe(before);
  });

  it('repairs the major tag of a released version and leaves the exact tag alone', async () => {
    const fixture = await createFixture('1.1.0');
    const { output } = fixture;
    const remote = (...args: string[]) =>
      output.git('--git-dir', output.remoteDir, ...args);
    await output.write('README.md', '# Action 1.0.0\n');
    await output.commit('v1.0.0');
    await output.git('tag', 'v1.0.0');
    await output.git('tag', 'v1');
    await output.write('README.md', '# Action 1.1.0\n');
    const second = await output.commit('v1.1.0');
    await output.git('tag', 'v1.1.0');
    await output.git('push', '-q', 'origin', 'main', 'v1.0.0', 'v1.1.0', 'v1');

    const result = await run(fixture, { mode: 'apply', version: '1.1.0' });

    expect(result).toEqual({
      failed: false,
      state: 'released',
      version: '1.1.0',
      sourceCommit: undefined,
      messages: ['Moved v1 to v1.1.0.'],
      warnings: [],
    });
    expect(await remote('rev-parse', 'v1^{commit}')).toBe(second);
    expect(await remote('rev-parse', 'v1.1.0^{commit}')).toBe(second);
    expect(await remote('rev-parse', 'main')).toBe(second);
  });

  it('fails when the source tag does not exist', async () => {
    const fixture = await createFixture('1.0.0');
    const { source, output } = fixture;
    await source.git('tag', '-d', '@versionflow/action@1.0.0');

    const result = await run(fixture, { mode: 'apply', version: '1.0.0' });

    expect(result).toEqual({
      failed: true,
      state: 'release',
      version: '1.0.0',
      sourceCommit: undefined,
      messages: [
        'The tag @versionflow/action@1.0.0 does not exist in this repository. Run the publish job first.',
      ],
      warnings: [],
    });
    expect(await output.git('ls-remote', output.remoteDir)).toBe('');
  });

  it('fails when the source checkout is at another commit', async () => {
    const fixture = await createFixture('1.0.0');
    const { source, output, sourceCommit } = fixture;
    await source.write('later.txt', 'later\n');
    await source.commit('docs: later');

    const result = await run(fixture, { mode: 'apply', version: '1.0.0' });

    expect(result).toEqual({
      failed: true,
      state: 'release',
      version: '1.0.0',
      sourceCommit,
      messages: [
        'The source checkout is not at the commit of @versionflow/action@1.0.0.',
      ],
      warnings: [],
    });
    expect(await output.git('ls-remote', output.remoteDir)).toBe('');
  });

  it('fails when the source tag is on a commit that is not on the checked-out history', async () => {
    const fixture = await createFixture('1.0.0');
    const { source, output } = fixture;
    await source.git('tag', '-d', '@versionflow/action@1.0.0');
    await source.git('checkout', '-q', '-b', 'side');
    await source.write('side.txt', 'side\n');
    const side = await source.commit('feat: side');
    await source.git('tag', '@versionflow/action@1.0.0');
    await source.git('checkout', '-q', 'main');

    const result = await run(fixture, { mode: 'apply', version: '1.0.0' });

    expect(result).toEqual({
      failed: true,
      state: 'release',
      version: '1.0.0',
      sourceCommit: side,
      messages: [
        'The tag @versionflow/action@1.0.0 is not on the history of the commit this run checked out.',
      ],
      warnings: [],
    });
    expect(await output.git('ls-remote', output.remoteDir)).toBe('');
  });

  it('fails in plan mode when the source tag is on a commit that is not on the checked-out history', async () => {
    const fixture = await createFixture('1.0.0');
    const { source, output } = fixture;
    await source.git('tag', '-d', '@versionflow/action@1.0.0');
    await source.git('checkout', '-q', '-b', 'side');
    await source.write('side.txt', 'side\n');
    const side = await source.commit('feat: side');
    await source.git('tag', '@versionflow/action@1.0.0');
    await source.git('checkout', '-q', 'main');

    const result = await run(fixture, { mode: 'plan', version: '1.0.0' });

    expect(result).toEqual({
      failed: true,
      state: 'release',
      version: '1.0.0',
      sourceCommit: side,
      messages: [
        'The tag @versionflow/action@1.0.0 is not on the history of the commit this run checked out.',
      ],
      warnings: [],
    });
    expect(await output.git('ls-remote', output.remoteDir)).toBe('');
  });

  it('pushes nothing when a file of the output is missing', async () => {
    const fixture = await createFixture('1.0.0');
    const { source, output } = fixture;
    await rm(path.join(source.dir, 'packages/action/CHANGELOG.md'));

    await expect(
      run(fixture, { mode: 'apply', version: '1.0.0' }),
    ).rejects.toThrow('CHANGELOG.md');
    expect(await output.git('ls-remote', output.remoteDir)).toBe('');
  });

  it('only reports in plan mode', async () => {
    const fixture = await createFixture('1.0.0');
    const { output, sourceCommit } = fixture;

    const result = await run(fixture, { mode: 'plan', version: '1.0.0' });

    expect(result).toEqual({
      failed: false,
      state: 'release',
      version: '1.0.0',
      sourceCommit,
      messages: ['v1.0.0 is not released yet.'],
      warnings: [],
    });
    expect(await output.git('ls-remote', output.remoteDir)).toBe('');
  });
});
