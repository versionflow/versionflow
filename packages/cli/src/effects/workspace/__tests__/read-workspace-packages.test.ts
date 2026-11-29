import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { readWorkspacePackages } from '../read-workspace-packages.js';

const state = { root: '', namelessRoot: '' };

async function writeWorkspace(root: string) {
  await writeFile(
    join(root, 'package.json'),
    JSON.stringify({ name: 'root', private: true }),
  );
  await writeFile(
    join(root, 'pnpm-workspace.yaml'),
    "packages:\n  - 'packages/*'\n",
  );
}

async function writePackage(
  root: string,
  dir: string,
  packageJson: Record<string, unknown>,
) {
  await mkdir(join(root, 'packages', dir), { recursive: true });
  await writeFile(
    join(root, 'packages', dir, 'package.json'),
    JSON.stringify(packageJson),
  );
}

describe('readWorkspacePackages', () => {
  beforeAll(async () => {
    state.root = await mkdtemp(join(tmpdir(), 'vf-workspace-'));
    await writeWorkspace(state.root);
    await writePackage(state.root, 'b', { name: 'b', version: '1.0.0' });
    await writePackage(state.root, 'a', {
      name: 'a',
      version: '1.0.0',
      devDependencies: { b: '^1.0.0' },
      peerDependencies: { b: '>=1.0.0' },
    });
  });

  afterAll(async () => {
    await rm(state.root, { recursive: true, force: true });
    if (state.namelessRoot !== '') {
      await rm(state.namelessRoot, { recursive: true, force: true });
    }
  });

  it('records every dependency edge in field order, dependents and directories', async () => {
    const packages = await readWorkspacePackages(state.root);

    expect(packages['a']?.dependencies['b']).toEqual([
      { type: 'dev', versionSpecifier: '^1.0.0' },
      { type: 'peer', versionSpecifier: '>=1.0.0' },
    ]);
    expect(packages['b']?.dependents).toEqual(['a']);
    expect(packages['a']?.absoluteDirPath).toBe(
      join(state.root, 'packages', 'a'),
    );
    expect(packages['b']?.absoluteDirPath).toBe(
      join(state.root, 'packages', 'b'),
    );
  });

  it('reads again on every call', async () => {
    const first = await readWorkspacePackages(state.root);
    await writePackage(state.root, 'b', { name: 'b', version: '2.0.0' });
    const second = await readWorkspacePackages(state.root);

    expect(first['b']?.packageJson.version).toBe('1.0.0');
    expect(second['b']?.packageJson.version).toBe('2.0.0');
    expect(second).not.toBe(first);
  });

  it('rejects with the reading error, such as a package without a name', async () => {
    state.namelessRoot = await mkdtemp(join(tmpdir(), 'vf-workspace-'));
    await writeWorkspace(state.namelessRoot);
    await writePackage(state.namelessRoot, 'c', { version: '1.0.0' });

    await expect(readWorkspacePackages(state.namelessRoot)).rejects.toThrow(
      'The following package.jsons are missing the "name" field:\npackages/c/package.json',
    );
  });

  // `constructor` is a real npm package, and a plain object already has a
  // property of that name.
  describe('package names that plain objects already have as properties', () => {
    const shadowing = { root: '' };

    beforeAll(async () => {
      shadowing.root = await mkdtemp(join(tmpdir(), 'vf-workspace-'));
      await writeWorkspace(shadowing.root);
      await writePackage(shadowing.root, 'app', {
        name: 'app',
        version: '1.0.0',
        dependencies: { constructor: '^1.0.0' },
      });
      await writePackage(shadowing.root, 'lib', {
        name: 'lib',
        version: '1.0.0',
      });
    });

    afterAll(async () => {
      await rm(shadowing.root, { recursive: true, force: true });
    });

    it('reads a package that depends on "constructor"', async () => {
      const packages = await readWorkspacePackages(shadowing.root);

      expect(packages['app']?.dependencies['constructor']).toEqual([
        { type: 'prod', versionSpecifier: '^1.0.0' },
      ]);
    });

    it('finds no package or dependency under a name nothing declares', async () => {
      const packages = await readWorkspacePackages(shadowing.root);

      expect(packages['constructor']).toBeUndefined();
      expect(packages['lib']?.dependencies['constructor']).toBeUndefined();
    });
  });
});
