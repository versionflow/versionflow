import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';

import { YARN_PACKAGE_NOT_FOUND_STDOUT } from './yarn-package-not-found-stdout.js';
import { createYarnBerryAdapter } from '../create-yarn-berry-adapter.js';
import os from 'node:os';
import path from 'node:path';
import { runCommand } from '../run-command.js';

vi.mock('../run-command.js', () => ({
  runCommand: vi.fn(),
}));

const mockedRunCommand = vi.mocked(runCommand);

const ok = (stdout = '') => ({ stdout, stderr: '', exitCode: 0 });

describe('createYarnBerryAdapter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getPublishedPackageInfo', () => {
    test('queries yarn npm info and reads the versions and dist-tags', async () => {
      mockedRunCommand.mockResolvedValue(
        ok(
          '{"name":"@s/a","versions":["1.0.0","1.1.0-next.0"],"dist-tags":{"latest":"1.0.0","next":"1.1.0-next.0"}}\n',
        ),
      );

      await expect(
        createYarnBerryAdapter().getPublishedPackageInfo('@s/a'),
      ).resolves.toEqual({
        versions: ['1.0.0', '1.1.0-next.0'],
        distTags: { latest: '1.0.0', next: '1.1.0-next.0' },
      });
      expect(mockedRunCommand).toHaveBeenCalledWith(
        'yarn',
        ['npm', 'info', '@s/a', '--fields', 'versions,dist-tags', '--json'],
        {},
      );
    });

    test('asks the override registry through the environment', async () => {
      mockedRunCommand.mockResolvedValue(
        ok('{"name":"@s/a","versions":[],"dist-tags":{}}\n'),
      );

      await createYarnBerryAdapter().getPublishedPackageInfo('@s/a', {
        url: 'http://localhost:4873/',
        scope: '@s',
      });

      expect(mockedRunCommand).toHaveBeenCalledWith('yarn', expect.any(Array), {
        env: {
          YARN_NPM_REGISTRY_SERVER: 'http://localhost:4873/',
          YARN_NPM_PUBLISH_REGISTRY: 'http://localhost:4873/',
        },
      });
    });

    test('returns nothing published when the registry answers 404', async () => {
      mockedRunCommand.mockResolvedValue({
        stdout: YARN_PACKAGE_NOT_FOUND_STDOUT,
        stderr: '',
        exitCode: 1,
      });

      await expect(
        createYarnBerryAdapter().getPublishedPackageInfo('@s/a'),
      ).resolves.toEqual({ versions: [], distTags: {} });
    });

    test('throws, naming the signal, when yarn is killed — even with partial output', async () => {
      mockedRunCommand.mockResolvedValue({
        stdout: YARN_PACKAGE_NOT_FOUND_STDOUT,
        stderr: '',
        exitCode: null,
        signal: 'SIGKILL',
      });

      await expect(
        createYarnBerryAdapter().getPublishedPackageInfo('@s/a'),
      ).rejects.toThrow(
        'Failed to query published versions for "@s/a": yarn npm info was terminated by SIGKILL',
      );
    });

    test('throws on any other failure, naming the package', async () => {
      mockedRunCommand.mockResolvedValue({
        stdout:
          '{"type":"error","name":1,"displayName":"YN0001","indent":"","data":"RequestError: connect ECONNREFUSED 127.0.0.1:1"}\n',
        stderr: '',
        exitCode: 1,
      });

      await expect(
        createYarnBerryAdapter().getPublishedPackageInfo('@s/a'),
      ).rejects.toThrow(/@s\/a.*ECONNREFUSED/);
    });
  });

  describe('publish', () => {
    let pkgDir: string;

    beforeEach(async () => {
      pkgDir = await mkdtemp(path.join(os.tmpdir(), 'vf-yarn-adapter-'));
      await writeFile(
        path.join(pkgDir, 'package.json'),
        JSON.stringify({ name: '@s/a', version: '1.0.0' }),
      );
    });

    afterEach(async () => {
      await rm(pkgDir, { recursive: true, force: true });
    });

    test('runs yarn npm publish with the tag from the package dir', async () => {
      mockedRunCommand.mockResolvedValue(ok());

      await createYarnBerryAdapter().publish(pkgDir, 'next');

      expect(mockedRunCommand).toHaveBeenCalledTimes(1);
      expect(mockedRunCommand).toHaveBeenCalledWith(
        'yarn',
        ['npm', 'publish', '--tag', 'next'],
        { cwd: pkgDir, inheritStdio: true },
      );
    });

    test('throws, naming the signal, when yarn is killed', async () => {
      mockedRunCommand.mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: null,
        signal: 'SIGKILL',
      });

      await expect(
        createYarnBerryAdapter().publish(pkgDir, 'latest'),
      ).rejects.toThrow(
        `yarn npm publish was terminated by SIGKILL in ${pkgDir}`,
      );
    });

    test('throws when yarn exits non-zero', async () => {
      mockedRunCommand.mockResolvedValue({
        stdout: '',
        stderr: '',
        exitCode: 1,
      });

      await expect(
        createYarnBerryAdapter().publish(pkgDir, 'latest'),
      ).rejects.toThrow(/yarn npm publish failed/);
    });

    test('overrides the registry through YARN_* env for an unscoped package', async () => {
      mockedRunCommand.mockResolvedValue(ok());

      await createYarnBerryAdapter().publish(pkgDir, 'snapshot', {
        url: 'http://reg.test/',
        scope: undefined,
      });

      expect(mockedRunCommand).toHaveBeenCalledTimes(1);
      expect(mockedRunCommand).toHaveBeenCalledWith(
        'yarn',
        ['npm', 'publish', '--tag', 'snapshot'],
        {
          cwd: pkgDir,
          inheritStdio: true,
          env: {
            YARN_NPM_REGISTRY_SERVER: 'http://reg.test/',
            YARN_NPM_PUBLISH_REGISTRY: 'http://reg.test/',
          },
        },
      );
    });

    test('accepts a manifest that already pins the override registry, without reading the scope config', async () => {
      await writeFile(
        path.join(pkgDir, 'package.json'),
        JSON.stringify({
          name: '@s/a',
          version: '1.0.0',
          publishConfig: { registry: 'http://reg.test' },
        }),
      );
      mockedRunCommand.mockResolvedValue(ok());

      await createYarnBerryAdapter().publish(pkgDir, 'snapshot', {
        url: 'http://reg.test/',
        scope: '@s',
      });

      expect(mockedRunCommand).toHaveBeenCalledTimes(1);
      expect(mockedRunCommand.mock.calls[0]?.[1]).toEqual([
        'npm',
        'publish',
        '--tag',
        'snapshot',
      ]);
    });

    test('refuses an override that a different publishConfig.registry would beat', async () => {
      await writeFile(
        path.join(pkgDir, 'package.json'),
        JSON.stringify({
          name: '@s/a',
          version: '1.0.0',
          publishConfig: { registry: 'https://elsewhere.test/' },
        }),
      );

      await expect(
        createYarnBerryAdapter().publish(pkgDir, 'snapshot', {
          url: 'http://reg.test/',
          scope: '@s',
        }),
      ).rejects.toThrow(/publishConfig\.registry/);
      expect(mockedRunCommand).not.toHaveBeenCalled();
    });

    test('refuses an override that a scope publish registry would beat', async () => {
      mockedRunCommand.mockResolvedValueOnce(
        ok('{"s":{"npmPublishRegistry":"https://scoped.test/"}}\n'),
      );

      await expect(
        createYarnBerryAdapter().publish(pkgDir, 'snapshot', {
          url: 'http://reg.test/',
          scope: '@s',
        }),
      ).rejects.toThrow(/npmScopes\.s\.npmPublishRegistry/);
      expect(mockedRunCommand).toHaveBeenCalledTimes(1);
      expect(mockedRunCommand).toHaveBeenCalledWith(
        'yarn',
        ['config', 'get', 'npmScopes', '--json'],
        { cwd: pkgDir },
      );
    });

    test('allows a scope whose only setting is npmRegistryServer, which publish ignores', async () => {
      mockedRunCommand
        .mockResolvedValueOnce(
          ok(
            '{"s":{"npmPublishRegistry":null,"npmRegistryServer":"https://scoped.test/"}}\n',
          ),
        )
        .mockResolvedValueOnce(ok());

      await createYarnBerryAdapter().publish(pkgDir, 'snapshot', {
        url: 'http://reg.test/',
        scope: '@s',
      });

      expect(mockedRunCommand).toHaveBeenLastCalledWith(
        'yarn',
        ['npm', 'publish', '--tag', 'snapshot'],
        expect.objectContaining({
          env: expect.objectContaining({
            YARN_NPM_PUBLISH_REGISTRY: 'http://reg.test/',
          }) as unknown,
        }),
      );
    });
  });

  describe('getConfiguredRegistryUrl', () => {
    test('prefers the scope publish registry', async () => {
      mockedRunCommand.mockResolvedValueOnce(
        ok('{"s":{"npmPublishRegistry":"https://npm.pkg.github.com"}}\n'),
      );

      await expect(
        createYarnBerryAdapter().getConfiguredRegistryUrl('@s'),
      ).resolves.toBe('https://npm.pkg.github.com');
      expect(mockedRunCommand).toHaveBeenCalledTimes(1);
    });

    test('falls back to npmPublishRegistry when the scope has none', async () => {
      mockedRunCommand
        .mockResolvedValueOnce(ok('undefined\n'))
        .mockResolvedValueOnce(ok('http://publish.test\n'));

      await expect(
        createYarnBerryAdapter().getConfiguredRegistryUrl('@s'),
      ).resolves.toBe('http://publish.test');
      expect(mockedRunCommand).toHaveBeenLastCalledWith('yarn', [
        'config',
        'get',
        'npmPublishRegistry',
      ]);
    });

    test('falls back to npmRegistryServer when npmPublishRegistry is null', async () => {
      mockedRunCommand
        .mockResolvedValueOnce(ok('null\n'))
        .mockResolvedValueOnce(ok('http://127.0.0.1:4873\n'));

      await expect(
        createYarnBerryAdapter().getConfiguredRegistryUrl(undefined),
      ).resolves.toBe('http://127.0.0.1:4873');
      expect(mockedRunCommand).toHaveBeenCalledTimes(2);
      expect(mockedRunCommand).toHaveBeenLastCalledWith('yarn', [
        'config',
        'get',
        'npmRegistryServer',
      ]);
    });

    test('reads a coloured null as unset', async () => {
      // On GitHub Actions Yarn colours its output, printing an unset key in bold.
      mockedRunCommand
        .mockResolvedValueOnce(ok('\u001b[1mnull\u001b[22m\n'))
        .mockResolvedValueOnce(ok('http://127.0.0.1:4873\n'));

      await expect(
        createYarnBerryAdapter().getConfiguredRegistryUrl(undefined),
      ).resolves.toBe('http://127.0.0.1:4873');
    });

    test("falls back to Yarn's default registry when nothing answers", async () => {
      mockedRunCommand.mockResolvedValue({
        stdout: '',
        stderr: 'boom',
        exitCode: 1,
      });

      await expect(
        createYarnBerryAdapter().getConfiguredRegistryUrl(undefined),
      ).resolves.toBe('https://registry.yarnpkg.com');
    });
  });
});
