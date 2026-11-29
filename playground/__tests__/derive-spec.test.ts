import { describe, expect, it, onTestFinished } from 'vitest';

import { buildFixture } from '@versionflow/test-fixtures/fixture';
import { deriveSpecFromRepo } from '../src/derive-spec.js';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';

describe('deriveSpecFromRepo', () => {
  it('reproduces packages, versions, and dependency edges', async () => {
    const source = await buildFixture({
      packages: {
        app: {
          version: '2.3.4',
          deps: { ui: '^1.0.0' },
          devDeps: { tooling: '^1.0.0' },
          optionalDeps: { ui: '^1.0.0' },
        },
        ui: { version: '1.0.0' },
        tooling: { version: '1.0.0', private: true },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'ui'],
          releaseBranch: 'main',
        },
      },
      branch: 'main',
    });
    onTestFinished(() => rm(source.dir, { recursive: true, force: true }));

    const spec = await deriveSpecFromRepo(source.dir);

    expect(Object.keys(spec.packages).sort()).toEqual([
      `${source.scope}/app`,
      `${source.scope}/tooling`,
      `${source.scope}/ui`,
    ]);

    const app = spec.packages[`${source.scope}/app`];
    expect(app?.version).toBe('2.3.4');
    expect(app?.deps).toEqual({ [`${source.scope}/ui`]: '^1.0.0' });
    expect(app?.devDeps).toEqual({ [`${source.scope}/tooling`]: '^1.0.0' });
    expect(app?.optionalDeps).toEqual({ [`${source.scope}/ui`]: '^1.0.0' });

    expect(spec.packages[`${source.scope}/tooling`]?.private).toBe(true);
  });

  it("keeps the scanned repo's directory layout", async () => {
    const source = await buildFixture({
      packages: {
        web: { version: '1.0.0', dir: 'apps/web' },
        ui: { version: '1.0.0', dir: 'libs/shared/ui' },
      },
      branch: 'main',
    });
    onTestFinished(() => rm(source.dir, { recursive: true, force: true }));

    const spec = await deriveSpecFromRepo(source.dir);

    expect(spec.packages[`${source.scope}/web`]?.dir).toBe('apps/web');
    expect(spec.packages[`${source.scope}/ui`]?.dir).toBe('libs/shared/ui');
  });

  it("copies the scanned repo's catalogs", async () => {
    const source = await buildFixture({
      packages: {
        app: { version: '1.0.0', deps: { 'is-odd': 'catalog:' } },
      },
      catalog: { 'is-odd': '^3.0.1' },
      catalogs: { tooling: { 'is-even': '^1.0.0' } },
      branch: 'main',
      useLiteralPackageNames: true,
    });
    onTestFinished(() => rm(source.dir, { recursive: true, force: true }));

    const spec = await deriveSpecFromRepo(source.dir);

    // Without these the derived fixture reproduces `catalog:` specifiers with
    // nothing behind them, and `publish` fails on the first package that has
    // one.
    expect(spec.catalog).toEqual({ 'is-odd': '^3.0.1' });
    expect(spec.catalogs).toEqual({ tooling: { 'is-even': '^1.0.0' } });
    expect(spec.packages['app']?.deps).toEqual({ 'is-odd': 'catalog:' });
  });

  it('omits flows by default so the user runs init', async () => {
    const source = await buildFixture({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      branch: 'main',
    });
    onTestFinished(() => rm(source.dir, { recursive: true, force: true }));

    const spec = await deriveSpecFromRepo(source.dir);

    expect(spec.flows).toBeUndefined();
  });

  it('carries the config over when asked', async () => {
    const source = await buildFixture({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      branch: 'main',
    });
    onTestFinished(() => rm(source.dir, { recursive: true, force: true }));

    const spec = await deriveSpecFromRepo(source.dir, { includeConfig: true });

    expect(spec.flows?.['stable']?.include).toEqual([`${source.scope}/app`]);
  });

  it('names a detected package manager that has no profile', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'vf-derive-spec-'));
    onTestFinished(() => rm(dir, { recursive: true, force: true }));
    await writeFile(
      path.join(dir, 'package.json'),
      JSON.stringify({ name: 'root', packageManager: 'bun@1.1.0' }),
    );

    await expect(deriveSpecFromRepo(dir)).rejects.toThrow(
      'Detected package manager "bun", which the playground has no profile for. Pass --package-manager pnpm to model it as pnpm instead.',
    );
  });
});
