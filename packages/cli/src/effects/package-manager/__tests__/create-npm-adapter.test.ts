import { beforeEach, describe, expect, test, vi } from 'vitest';

import { createNpmAdapter } from '../create-npm-adapter.js';
import { runCommand } from '../run-command.js';

vi.mock('../run-command.js', () => ({
  runCommand: vi.fn(),
}));

const mockedRunCommand = vi.mocked(runCommand);

describe('createNpmAdapter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('getPublishedPackageInfo parses versions and dist-tags in one call', async () => {
    mockedRunCommand.mockResolvedValue({
      stdout: '{"versions":["1.0.0","1.1.0"],"dist-tags":{"latest":"1.1.0"}}',
      stderr: '',
      exitCode: 0,
    });

    const info = await createNpmAdapter().getPublishedPackageInfo('pkg-a');

    expect(info).toEqual({
      versions: ['1.0.0', '1.1.0'],
      distTags: { latest: '1.1.0' },
    });
    expect(mockedRunCommand).toHaveBeenCalledTimes(1);
    expect(mockedRunCommand).toHaveBeenCalledWith('npm', [
      'view',
      'pkg-a',
      'versions',
      'dist-tags',
      '--json',
    ]);
  });

  test('getPublishedPackageInfo asks the override registry, scoped form included', async () => {
    mockedRunCommand.mockResolvedValue({
      stdout: '{"versions":[],"dist-tags":{}}',
      stderr: '',
      exitCode: 0,
    });

    await createNpmAdapter().getPublishedPackageInfo('@s/a', {
      url: 'http://localhost:4873/',
      scope: '@s',
    });

    expect(mockedRunCommand).toHaveBeenCalledWith('npm', [
      'view',
      '@s/a',
      'versions',
      'dist-tags',
      '--json',
      '--registry',
      'http://localhost:4873/',
      '--@s:registry=http://localhost:4873/',
    ]);
  });

  test('getPublishedPackageInfo returns nothing on a 404 (package not published)', async () => {
    mockedRunCommand.mockResolvedValue({
      stdout: '',
      stderr: 'npm error code E404\nnpm error 404 Not Found',
      exitCode: 1,
    });

    await expect(
      createNpmAdapter().getPublishedPackageInfo('pkg-a'),
    ).resolves.toEqual({ versions: [], distTags: {} });
  });

  test('getPublishedPackageInfo throws on a non-404 failure', async () => {
    mockedRunCommand.mockResolvedValue({
      stdout: '',
      stderr: 'npm error network timeout',
      exitCode: 1,
    });

    await expect(
      createNpmAdapter().getPublishedPackageInfo('pkg-a'),
    ).rejects.toThrow(/pkg-a/);
  });

  test('getPublishedPackageInfo throws, naming the signal, when npm is killed — even with partial output', async () => {
    mockedRunCommand.mockResolvedValue({
      stdout: '{"error":{"code":"E404","summary":"Not Found"}}',
      stderr: '',
      exitCode: null,
      signal: 'SIGKILL',
    });

    await expect(
      createNpmAdapter().getPublishedPackageInfo('pkg-a'),
    ).rejects.toThrow(
      'Failed to query published versions for "pkg-a": npm view was terminated by SIGKILL',
    );
  });

  test('publish invokes npm with the tag and cwd', async () => {
    mockedRunCommand.mockResolvedValue({ stdout: '', stderr: '', exitCode: 0 });

    await createNpmAdapter().publish('/repo/packages/pkg-a', 'latest');

    expect(mockedRunCommand).toHaveBeenCalledWith(
      'npm',
      ['publish', '--tag', 'latest'],
      { cwd: '/repo/packages/pkg-a', inheritStdio: true },
    );
  });

  test('publish throws when npm exits non-zero', async () => {
    mockedRunCommand.mockResolvedValue({ stdout: '', stderr: '', exitCode: 1 });

    await expect(
      createNpmAdapter().publish('/repo/pkg-a', 'latest'),
    ).rejects.toThrow();
  });

  test('publish throws, naming the signal, when npm is killed', async () => {
    mockedRunCommand.mockResolvedValue({
      stdout: '',
      stderr: '',
      exitCode: null,
      signal: 'SIGKILL',
    });

    await expect(
      createNpmAdapter().publish('/repo/pkg-a', 'latest'),
    ).rejects.toThrow('npm publish was terminated by SIGKILL in /repo/pkg-a');
  });

  test('getConfiguredRegistryUrl prefers a registry configured for the scope', async () => {
    mockedRunCommand.mockResolvedValueOnce({
      stdout: 'https://npm.pkg.github.com/\n',
      stderr: '',
      exitCode: 0,
    });

    await expect(
      createNpmAdapter().getConfiguredRegistryUrl('@scope'),
    ).resolves.toBe('https://npm.pkg.github.com/');

    expect(mockedRunCommand).toHaveBeenCalledTimes(1);
    expect(mockedRunCommand).toHaveBeenCalledWith('npm', [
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
      createNpmAdapter().getConfiguredRegistryUrl('@scope'),
    ).resolves.toBe('http://localhost:4873/');

    expect(mockedRunCommand).toHaveBeenLastCalledWith('npm', [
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
      createNpmAdapter().getConfiguredRegistryUrl(undefined),
    ).resolves.toBe('http://localhost:4873/');

    expect(mockedRunCommand).toHaveBeenCalledTimes(1);
    expect(mockedRunCommand).toHaveBeenCalledWith('npm', [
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
      createNpmAdapter().getConfiguredRegistryUrl(undefined),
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
      await createNpmAdapter().publish('/repo/a', 'snapshot', {
        url: 'http://reg.test/',
        scope: '@s',
      });

      expect(mockedRunCommand).toHaveBeenCalledWith(
        'npm',
        [
          'publish',
          '--tag',
          'snapshot',
          '--registry',
          'http://reg.test/',
          '--@s:registry=http://reg.test/',
        ],
        { cwd: '/repo/a', inheritStdio: true },
      );
    });

    test('omits the scope argument for an unscoped package', async () => {
      await createNpmAdapter().publish('/repo/a', 'snapshot', {
        url: 'http://reg.test/',
        scope: undefined,
      });

      expect(mockedRunCommand).toHaveBeenCalledWith(
        'npm',
        ['publish', '--tag', 'snapshot', '--registry', 'http://reg.test/'],
        { cwd: '/repo/a', inheritStdio: true },
      );
    });
  });
});
