import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire, isBuiltin } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { beforeAll, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const execFileAsync = promisify(execFile);
const PACKAGE_DIR = path.dirname(
  require.resolve('@versionflow/action/package.json'),
);

describe('the action bundle', () => {
  let first = '';
  let second = '';

  beforeAll(async () => {
    first = await mkdtemp(path.join(os.tmpdir(), 'vf-bundle-'));
    second = await mkdtemp(path.join(os.tmpdir(), 'vf-bundle-'));
    for (const outdir of [first, second]) {
      await execFileAsync(
        'pnpm',
        ['exec', 'tsx', 'scripts/build.ts', '--outdir', outdir],
        { cwd: PACKAGE_DIR },
      );
    }
    return async () => {
      await rm(first, { recursive: true, force: true });
      await rm(second, { recursive: true, force: true });
    };
  });

  it('is the same bytes on every build', async () => {
    for (const file of [
      'release-pr.mjs',
      'publish.mjs',
      'release.mjs',
      'THIRD-PARTY-LICENSES.txt',
    ]) {
      expect(await readFile(path.join(first, file))).toEqual(
        await readFile(path.join(second, file)),
      );
    }
  });

  it.each(['release-pr.mjs', 'publish.mjs', 'release.mjs'])(
    '%s imports nothing but Node built-ins',
    async (file) => {
      const source = await readFile(path.join(first, file), 'utf8');
      const specifiers = [
        ...source.matchAll(/^import (?:.* from )?["']([^"']+)["'];$/gm),
      ].map(([, name]) => name);
      expect(specifiers.length).toBeGreaterThan(0);
      expect(specifiers.filter((name) => !isBuiltin(name ?? ''))).toEqual([]);
    },
  );

  it('lists the licence of every bundled package', async () => {
    const notices = await readFile(
      path.join(first, 'THIRD-PARTY-LICENSES.txt'),
      'utf8',
    );
    for (const name of ['simple-git', 'zod', 'debug', 'ms']) {
      expect(notices).toMatch(
        new RegExp(`^${name}@\\d+\\.\\d+\\.\\d+ \\(MIT\\)$`, 'm'),
      );
    }
  });
});
