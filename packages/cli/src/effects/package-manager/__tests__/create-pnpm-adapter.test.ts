import { beforeEach, describe, expect, test, vi } from 'vitest';

import { createPnpmAdapter } from '../create-pnpm-adapter.js';
import { runCommand } from '../run-command.js';

vi.mock('../run-command.js', () => ({
  runCommand: vi.fn(),
}));

const mockedRunCommand = vi.mocked(runCommand);

describe('createPnpmAdapter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('getPublishedPackageInfo parses versions and dist-tags in one call', async () => {
    mockedRunCommand.mockResolvedValue({
      stdout: '{"versions":["1.0.0","1.1.0"],"dist-tags":{"latest":"1.1.0"}}',
      stderr: '',
      exitCode: 0,
    });

    const info = await createPnpmAdapter().getPublishedPackageInfo('pkg-a');

    expect(info).toEqual({
      versions: ['1.0.0', '1.1.0'],
      distTags: { latest: '1.1.0' },
    });
    expect(mockedRunCommand).toHaveBeenCalledTimes(1);
    expect(mockedRunCommand).toHaveBeenCalledWith('pnpm', [
      'view',
      'pkg-a',
      'versions',
      'dist-tags',
      '--json',
    ]);
  });

  test('getPublishedPackageInfo returns nothing on a 404 (package not published)', async () => {
    mockedRunCommand.mockResolvedValue({
      stdout: '',
      stderr: 'ERR_PNPM_FETCH_404  GET https://registry.npmjs.org/pkg-a: 404',
      exitCode: 1,
    });

    await expect(
      createPnpmAdapter().getPublishedPackageInfo('pkg-a'),
    ).resolves.toEqual({ versions: [], distTags: {} });
  });

  test('getPublishedPackageInfo throws on a non-404 failure', async () => {
    mockedRunCommand.mockResolvedValue({
      stdout: '',
      stderr: 'ERR_PNPM_FETCH_500  network timeout',
      exitCode: 1,
    });

    await expect(
      createPnpmAdapter().getPublishedPackageInfo('pkg-a'),
    ).rejects.toThrow(/pkg-a/);
  });

  test('getPublishedPackageInfo throws, naming the signal, when pnpm is killed — even with partial output', async () => {
    mockedRunCommand.mockResolvedValue({
      stdout: '{"error":{"code":"ERR_PNPM_FETCH_404","summary":"Not Found"}}',
      stderr: '',
      exitCode: null,
      signal: 'SIGKILL',
    });

    await expect(
      createPnpmAdapter().getPublishedPackageInfo('pkg-a'),
    ).rejects.toThrow(
      'Failed to query published versions for "pkg-a": pnpm view was terminated by SIGKILL',
    );
  });

  test('publish invokes pnpm with the tag, cwd, and --no-git-checks', async () => {
    mockedRunCommand.mockResolvedValue({ stdout: '', stderr: '', exitCode: 0 });

    await createPnpmAdapter().publish('/repo/packages/pkg-a', 'next');

    expect(mockedRunCommand).toHaveBeenCalledWith(
      'pnpm',
      ['publish', '--tag', 'next', '--no-git-checks'],
      { cwd: '/repo/packages/pkg-a', inheritStdio: true },
    );
  });

  test('publish throws when pnpm exits non-zero', async () => {
    mockedRunCommand.mockResolvedValue({ stdout: '', stderr: '', exitCode: 1 });

    await expect(
      createPnpmAdapter().publish('/repo/pkg-a', 'next'),
    ).rejects.toThrow();
  });

  test('publish throws, naming the signal, when pnpm is killed', async () => {
    mockedRunCommand.mockResolvedValue({
      stdout: '',
      stderr: '',
      exitCode: null,
      signal: 'SIGKILL',
    });

    await expect(
      createPnpmAdapter().publish('/repo/pkg-a', 'latest'),
    ).rejects.toThrow('pnpm publish was terminated by SIGKILL in /repo/pkg-a');
  });

  test('getConfiguredRegistryUrl prefers a registry configured for the scope', async () => {
    mockedRunCommand.mockResolvedValueOnce({
      stdout: 'https://npm.pkg.github.com/\n',
      stderr: '',
      exitCode: 0,
    });

    await expect(
      createPnpmAdapter().getConfiguredRegistryUrl('@scope'),
    ).resolves.toBe('https://npm.pkg.github.com/');

    expect(mockedRunCommand).toHaveBeenCalledTimes(1);
    expect(mockedRunCommand).toHaveBeenCalledWith('pnpm', [
      'config',
      'get',
      '@scope:registry',
    ]);
  });

  test('getConfiguredRegistryUrl falls back to the default registry key', async () => {
    mockedRunCommand
      .mockResolvedValueOnce({ stdout: 'undefined\n', stderr: '', exitCode: 0 })
      .mockResolvedValueOnce({
        stdout: 'http://localhost:4873/\n',
        stderr: '',
        exitCode: 0,
      });

    await expect(
      createPnpmAdapter().getConfiguredRegistryUrl('@scope'),
    ).resolves.toBe('http://localhost:4873/');

    expect(mockedRunCommand).toHaveBeenLastCalledWith('pnpm', [
      'config',
      'get',
      'registry',
    ]);
  });

  test('getConfiguredRegistryUrl skips the scope lookup for an unscoped package', async () => {
    mockedRunCommand.mockResolvedValueOnce({
      stdout: 'http://localhost:4873/\n',
      stderr: '',
      exitCode: 0,
    });

    await expect(
      createPnpmAdapter().getConfiguredRegistryUrl(undefined),
    ).resolves.toBe('http://localhost:4873/');

    expect(mockedRunCommand).toHaveBeenCalledTimes(1);
    expect(mockedRunCommand).toHaveBeenCalledWith('pnpm', [
      'config',
      'get',
      'registry',
    ]);
  });

  test('getConfiguredRegistryUrl falls back to npmjs when nothing is configured', async () => {
    mockedRunCommand.mockResolvedValue({
      stdout: 'undefined\n',
      stderr: '',
      exitCode: 0,
    });

    await expect(
      createPnpmAdapter().getConfiguredRegistryUrl(undefined),
    ).resolves.toBe('https://registry.npmjs.org/');
  });

  describe('publish registry override', () => {
    beforeEach(() => {
      mockedRunCommand.mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 0,
      });
    });

    test('passes the registry and the scope registry', async () => {
      await createPnpmAdapter().publish('/repo/a', 'snapshot', {
        url: 'http://reg.test/',
        scope: '@s',
      });

      expect(mockedRunCommand).toHaveBeenCalledWith(
        'pnpm',
        [
          'publish',
          '--tag',
          'snapshot',
          '--no-git-checks',
          '--registry',
          'http://reg.test/',
          '--@s:registry=http://reg.test/',
        ],
        { cwd: '/repo/a', inheritStdio: true },
      );
    });

    test('omits the scope argument for an unscoped package', async () => {
      await createPnpmAdapter().publish('/repo/a', 'snapshot', {
        url: 'http://reg.test/',
        scope: undefined,
      });

      expect(mockedRunCommand).toHaveBeenCalledWith(
        'pnpm',
        [
          'publish',
          '--tag',
          'snapshot',
          '--no-git-checks',
          '--registry',
          'http://reg.test/',
        ],
        { cwd: '/repo/a', inheritStdio: true },
      );
    });
  });
});
