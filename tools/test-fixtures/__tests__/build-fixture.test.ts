import { describe, expect, it } from 'vitest';

import type { BuiltFixture } from '../src/fixture/build-fixture.js';

import { buildFixture } from '../src/fixture/build-fixture.js';
import { createTempDir } from '../src/create-temp-dir.js';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { runCli } from '../src/run-cli.js';
import { runGit } from '../src/fixture/run-git.js';
import yaml from 'js-yaml';

async function readJson(filePath: string): Promise<unknown> {
  return JSON.parse(await readFile(filePath, 'utf-8')) as unknown;
}

describe('buildFixture', () => {
  it('materializes packages, scoping short names', async () => {
    const fixture = await buildFixture(
      {
        packages: {
          app: { version: '1.0.0', deps: { ui: '^1.0.0' } },
          ui: { version: '1.0.0' },
        },
        flows: {
          stable: {
            type: 'stable',
            include: ['app', 'ui'],
            releaseBranch: 'main',
          },
        },
        branch: 'main',
      },
      { dir: await createTempDir() },
    );

    const appPkgJson = (await readJson(
      path.join(fixture.dir, 'packages/app/package.json'),
    )) as {
      name: string;
      version: string;
      dependencies: Record<string, string>;
    };

    expect(appPkgJson.name).toBe(`${fixture.scope}/app`);
    expect(appPkgJson.version).toBe('1.0.0');
    expect(appPkgJson.dependencies).toEqual({
      [`${fixture.scope}/ui`]: '^1.0.0',
    });
  });

  it('scopes package names inside the config', async () => {
    const fixture = await buildFixture(
      {
        packages: { app: { version: '1.0.0' } },
        flows: {
          stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
        },
        branch: 'main',
      },
      { dir: await createTempDir() },
    );

    const config = (await readJson(
      path.join(fixture.dir, '.versionflow/config.json'),
    )) as { releaseFlows: { stable: { include: string[] } } };

    expect(config.releaseFlows.stable.include).toEqual([
      `${fixture.scope}/app`,
    ]);
  });

  it('writes changesets into the flow directory with scoped packages', async () => {
    const fixture = await buildFixture(
      {
        packages: { app: { version: '1.0.0' } },
        flows: {
          stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
        },
        changesets: {
          stable: [
            {
              bumpType: 'minor',
              packages: ['app'],
              changelogCategoryLabel: 'Feature',
              body: 'a new thing',
            },
          ],
        },
        branch: 'main',
      },
      { dir: await createTempDir() },
    );

    const changesetPath = path.join(fixture.dir, '.versionflow/stable/a.md');
    const contents = await readFile(changesetPath, 'utf-8');

    expect(contents).toContain('bumpType: minor');
    expect(contents).toContain(`- '${fixture.scope}/app'`);
    expect(contents).toContain('changelogCategoryLabel: Feature');
    expect(contents.endsWith('a new thing\n')).toBe(true);
  });

  it('creates a real git repo on the requested branch', async () => {
    const fixture = await buildFixture(
      {
        packages: { app: { version: '1.0.0' } },
        flows: {
          stable: {
            type: 'stable',
            include: ['app'],
            releaseBranch: 'release/next',
          },
        },
        branch: 'release/next',
      },
      { dir: await createTempDir() },
    );

    const branch = await runGit(fixture.dir, [
      'rev-parse',
      '--abbrev-ref',
      'HEAD',
    ]);

    expect(branch).toBe('release/next');
  });

  it('omits .versionflow entirely when no flows are given', async () => {
    const fixture = await buildFixture(
      {
        packages: { app: { version: '1.0.0' } },
        branch: 'main',
      },
      { dir: await createTempDir() },
    );

    await expect(
      readFile(path.join(fixture.dir, '.versionflow/config.json'), 'utf-8'),
    ).rejects.toThrow();
  });

  it('throws, naming the bad key, when changesets reference an unknown flow', async () => {
    await expect(
      buildFixture(
        {
          packages: { app: { version: '1.0.0' } },
          flows: {
            stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
          },
          // Typo'd flow name — silently dropping this would leave a test
          // running against a premise ("this changeset exists") that never
          // materialized on disk.
          changesets: {
            staable: [
              {
                bumpType: 'minor',
                packages: ['app'],
                changelogCategoryLabel: 'Feature',
              },
            ],
          },
          branch: 'main',
        },
        { dir: await createTempDir() },
      ),
    ).rejects.toThrow(/staable.*stable/s);
  });

  it('throws, naming the bad key, when flowStates reference an unknown flow', async () => {
    await expect(
      buildFixture(
        {
          packages: { app: { version: '1.0.0' } },
          flows: {
            stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
          },
          flowStates: {
            staable: { stages: {} },
          },
          branch: 'main',
        },
        { dir: await createTempDir() },
      ),
    ).rejects.toThrow(/staable.*stable/s);
  });

  it('writes an npm workspace root for the npm profile', async () => {
    const fixture = await buildFixture(
      {
        packages: { app: { version: '1.0.0' } },
        branch: 'main',
        packageManager: 'npm',
      },
      { dir: await createTempDir() },
    );

    const rootPkgJson = (await readJson(
      path.join(fixture.dir, 'package.json'),
    )) as { workspaces?: string[]; packageManager: string };

    expect(rootPkgJson.workspaces).toEqual(['packages/*']);
    expect(rootPkgJson.packageManager).toMatch(/^npm@/);

    // Load-bearing stub: without it, @manypkg/get-packages silently falls
    // back to its single-package `root` tool and reports zero workspace
    // packages. Contents don't matter, only existence.
    const lockfile = await readFile(
      path.join(fixture.dir, 'package-lock.json'),
      'utf-8',
    );
    expect(lockfile).toBeTruthy();
  });

  it('produces a fixture the CLI can resolve config from', async () => {
    const fixture = await buildFixture(
      {
        packages: { app: { version: '1.0.0' } },
        flows: {
          stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
        },
        branch: 'main',
      },
      { dir: await createTempDir() },
    );

    const result = await runCli(['version'], { cwd: fixture.dir });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Nothing to release');
  });

  it('applies a real version bump to an npm-profiled fixture', async () => {
    // Deliberately load-bearing on workspace resolution: an empty-changeset
    // "Nothing to release" run would pass identically whether or not the npm
    // profile's package-lock.json stub exists (see package-manager-profiles.ts),
    // because with zero resolved packages there is still nothing to release.
    // Only an assertion that a real bump landed on disk can fail when
    // @manypkg/get-packages silently resolves zero workspace packages.
    const fixture = await buildFixture(
      {
        packages: { app: { version: '1.0.0' } },
        flows: {
          stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
        },
        changesets: {
          stable: [
            {
              bumpType: 'minor',
              packages: ['app'],
              changelogCategoryLabel: 'Feature',
            },
          ],
        },
        branch: 'main',
        packageManager: 'npm',
      },
      { dir: await createTempDir() },
    );

    const result = await runCli(['version'], { cwd: fixture.dir });

    expect(result.exitCode).toBe(0);

    const appPkgJson = (await readJson(
      path.join(fixture.dir, 'packages/app/package.json'),
    )) as { version: string };

    expect(appPkgJson.version).toBe('1.1.0');
  });

  describe('registry config', () => {
    async function npmrc(fixture: BuiltFixture): Promise<string> {
      return readFile(path.join(fixture.dir, '.npmrc'), 'utf-8');
    }

    it('points a fixture with no registry of its own at an unreachable one', async () => {
      // Not "writes no .npmrc": with no .npmrc the fixture inherits the
      // machine's registry, which is npmjs.org, and `publish` can query and
      // push under whatever names the fixture uses.
      const fixture = await buildFixture(
        {
          packages: { app: { version: '1.0.0' } },
          branch: 'main',
        },
        { dir: await createTempDir() },
      );

      expect(await npmrc(fixture)).toContain('registry=http://127.0.0.1:1/');
    });

    it('pins the generated scope to the fixture registry', async () => {
      const fixture = await buildFixture(
        {
          packages: { app: { version: '1.0.0' } },
          branch: 'main',
          registryUrl: 'http://127.0.0.1:4999/',
        },
        { dir: await createTempDir() },
      );

      expect(await npmrc(fixture)).toContain(
        `${fixture.scope}:registry=http://127.0.0.1:4999/`,
      );
    });

    it('pins the real scopes when package names are literal', async () => {
      // A `--from` fixture keeps the scanned repo's names, so its packages
      // belong to that repo's scopes and not to the generated one. Pinning
      // only the generated scope pins a scope no package in the fixture uses.
      const fixture = await buildFixture(
        {
          packages: {
            '@acme/ui': { version: '1.0.0' },
            '@acme/web': { version: '1.0.0' },
            '@other/thing': { version: '1.0.0' },
            unscoped: { version: '1.0.0' },
          },
          branch: 'main',
          registryUrl: 'http://127.0.0.1:4999/',
          useLiteralPackageNames: true,
        },
        { dir: await createTempDir() },
      );

      const contents = await npmrc(fixture);
      const scopeLines = contents
        .split('\n')
        .filter((line) => line.includes(':registry='));

      expect(scopeLines).toEqual([
        '@acme:registry=http://127.0.0.1:4999/',
        '@other:registry=http://127.0.0.1:4999/',
      ]);
    });
  });

  describe('workspace links', () => {
    it('links a dependency into its dependent’s node_modules', async () => {
      // `pnpm publish` reads the installed dependency's version to resolve a
      // `workspace:` specifier. A fixture is never installed, so the link is
      // what stands in for one.
      const fixture = await buildFixture(
        {
          packages: {
            app: { version: '1.0.0', deps: { ui: 'workspace:*' } },
            ui: { version: '2.3.4' },
          },
          branch: 'main',
        },
        { dir: await createTempDir() },
      );

      const linked = (await readJson(
        path.join(
          fixture.packageDir('app'),
          'node_modules',
          fixture.packageName('ui'),
          'package.json',
        ),
      )) as { name: string; version: string };

      expect(linked.name).toBe(fixture.packageName('ui'));
      expect(linked.version).toBe('2.3.4');
    });

    it('links a dependency listed in more than one field exactly once', async () => {
      // Symlinking over an existing link throws EEXIST, so the same package in
      // both `deps` and `devDeps` would fail the whole build.
      const fixture = await buildFixture(
        {
          packages: {
            app: {
              version: '1.0.0',
              deps: { ui: 'workspace:*' },
              devDeps: { ui: 'workspace:*' },
              peerDeps: { ui: 'workspace:*' },
            },
            ui: { version: '2.3.4' },
          },
          branch: 'main',
        },
        { dir: await createTempDir() },
      );

      const entries = await readdir(
        path.join(fixture.packageDir('app'), 'node_modules', fixture.scope),
      );

      expect(entries).toEqual(['ui']);
    });

    it('ignores node_modules in git, so links stay out of every diff', async () => {
      const fixture = await buildFixture(
        {
          packages: {
            app: { version: '1.0.0', deps: { ui: 'workspace:*' } },
            ui: { version: '2.3.4' },
          },
          branch: 'main',
        },
        { dir: await createTempDir() },
      );

      const status = await runGit(fixture.dir, ['status', '--porcelain']);

      expect(status).toBe('');
    });
  });

  describe('gitignore', () => {
    it('keeps generated files out of the commit when a fixture is rebuilt over', async () => {
      // The fixture builder ends with `git add -A`, so anything already in the
      // directory and not ignored joins the commit. That is what a rebuild
      // over a used playground does: npm's cache and the `./vf` shim from the
      // previous run are sitting right there.
      const first = await buildFixture(
        {
          packages: { app: { version: '1.0.0' } },
          branch: 'main',
          gitignore: ['vf'],
        },
        { dir: await createTempDir() },
      );

      await mkdir(path.join(first.dir, '.npm-cache', '_cacache'), {
        recursive: true,
      });
      await writeFile(
        path.join(first.dir, '.npm-cache', '_cacache', 'blob'),
        'x',
        'utf-8',
      );
      await writeFile(path.join(first.dir, 'vf'), '#!/bin/sh\n', 'utf-8');
      await mkdir(path.join(first.dir, 'node_modules'), { recursive: true });
      await writeFile(
        path.join(first.dir, 'node_modules', 'left-over'),
        'x',
        'utf-8',
      );

      const rebuilt = await buildFixture(
        {
          packages: { app: { version: '1.0.0' } },
          branch: 'main',
          gitignore: ['vf'],
        },
        { dir: first.dir },
      );

      const tracked = await runGit(rebuilt.dir, ['ls-files']);

      expect(tracked).not.toContain('.npm-cache');
      expect(tracked).not.toContain('node_modules');
      expect(tracked.split('\n')).not.toContain('vf');
    });
  });

  describe('catalogs', () => {
    const catalogSpec = {
      packages: {
        app: {
          version: '1.0.0',
          deps: { 'is-odd': 'catalog:' },
          devDeps: { 'is-even': 'catalog:tooling' },
        },
      },
      catalog: { 'is-odd': '^3.0.1' },
      catalogs: { tooling: { 'is-even': '^1.0.0' } },
      branch: 'main',
      useLiteralPackageNames: true,
    } as const;

    it('copies them into the workspace root, leaving specifiers as they were', async () => {
      const fixture = await buildFixture(
        { ...catalogSpec },
        { dir: await createTempDir() },
      );

      const workspace = yaml.load(
        await readFile(path.join(fixture.dir, 'pnpm-workspace.yaml'), 'utf-8'),
      ) as {
        catalog: Record<string, string>;
        catalogs: Record<string, Record<string, string>>;
      };

      expect(workspace.catalog).toEqual({ 'is-odd': '^3.0.1' });
      expect(workspace.catalogs).toEqual({ tooling: { 'is-even': '^1.0.0' } });

      const appPkgJson = (await readJson(
        path.join(fixture.dir, 'packages/app/package.json'),
      )) as {
        dependencies: Record<string, string>;
        devDependencies: Record<string, string>;
      };

      expect(appPkgJson.dependencies['is-odd']).toBe('catalog:');
      expect(appPkgJson.devDependencies['is-even']).toBe('catalog:tooling');
    });

    it('inlines the ranges for a package manager that has no catalogs', async () => {
      const fixture = await buildFixture(
        {
          ...catalogSpec,
          packageManager: 'npm',
        },
        { dir: await createTempDir() },
      );

      const appPkgJson = (await readJson(
        path.join(fixture.dir, 'packages/app/package.json'),
      )) as {
        dependencies: Record<string, string>;
        devDependencies: Record<string, string>;
      };

      expect(appPkgJson.dependencies['is-odd']).toBe('^3.0.1');
      expect(appPkgJson.devDependencies['is-even']).toBe('^1.0.0');
    });

    it('throws, naming the dependency, when a specifier has no catalog entry', async () => {
      // Left to the package manager this surfaces as
      // ERR_PNPM_CATALOG_ENTRY_NOT_FOUND_FOR_SPEC at publish time, which
      // points at the fixture rather than at the spec that produced it.
      await expect(
        buildFixture(
          {
            packages: {
              app: { version: '1.0.0', deps: { 'is-odd': 'catalog:' } },
            },
            branch: 'main',
            useLiteralPackageNames: true,
          },
          { dir: await createTempDir() },
        ),
      ).rejects.toThrow(/"is-odd": "catalog:" has no matching catalog entry/);
    });
  });

  describe('package directories', () => {
    it('places a package at its requested dir and covers it with a workspace glob', async () => {
      const fixture = await buildFixture(
        {
          packages: {
            web: { version: '1.0.0', dir: 'apps/web', deps: { ui: '^1.0.0' } },
            ui: { version: '1.0.0', dir: 'libs/shared/ui' },
          },
          flows: {
            stable: {
              type: 'stable',
              include: ['web', 'ui'],
              releaseBranch: 'main',
            },
          },
          changesets: {
            stable: [
              {
                // Major, so `web`'s `^1.0.0` range no longer covers the new
                // version and it is bumped as a dependent — which is what
                // proves package discovery reached `apps/` as well.
                bumpType: 'major',
                packages: ['ui'],
                changelogCategoryLabel: 'Breaking',
              },
            ],
          },
          branch: 'main',
        },
        { dir: await createTempDir() },
      );

      expect(fixture.packageDir('web')).toBe(
        path.join(fixture.dir, 'apps/web'),
      );

      const workspace = await readFile(
        path.join(fixture.dir, 'pnpm-workspace.yaml'),
        'utf-8',
      );

      expect(workspace).toContain('apps/*');
      expect(workspace).toContain('libs/shared/*');
      expect(workspace).not.toContain('packages/*');

      // The glob assertions above only prove what was written. This proves
      // the CLI's own package discovery actually reaches both directories:
      // a bump lands on `ui`, and `web` is bumped as its dependent.
      const result = await runCli(['version'], { cwd: fixture.dir });

      expect(result.exitCode).toBe(0);

      const uiPkgJson = (await readJson(
        path.join(fixture.dir, 'libs/shared/ui/package.json'),
      )) as { version: string };
      const webPkgJson = (await readJson(
        path.join(fixture.dir, 'apps/web/package.json'),
      )) as { version: string };

      expect(uiPkgJson.version).toBe('2.0.0');
      expect(webPkgJson.version).toBe('1.0.1');
    });

    it('defaults to packages/<name>, flattening a scoped literal name', async () => {
      const fixture = await buildFixture(
        {
          packages: { '@acme/ui': { version: '1.0.0' } },
          branch: 'main',
          useLiteralPackageNames: true,
        },
        { dir: await createTempDir() },
      );

      expect(fixture.packageDir('@acme/ui')).toBe(
        path.join(fixture.dir, 'packages/@acme__ui'),
      );
    });

    it('rejects a dir that escapes the fixture root', async () => {
      await expect(
        buildFixture(
          {
            packages: { app: { version: '1.0.0', dir: '../outside' } },
            branch: 'main',
          },
          { dir: await createTempDir() },
        ),
      ).rejects.toThrow(/escapes the fixture root/);
    });

    it('rejects a dir that is the fixture root itself', async () => {
      await expect(
        buildFixture(
          {
            packages: { app: { version: '1.0.0', dir: '.' } },
            branch: 'main',
          },
          { dir: await createTempDir() },
        ),
      ).rejects.toThrow(/fixture root/);
    });

    it('rejects two packages resolving to the same directory', async () => {
      await expect(
        buildFixture(
          {
            packages: {
              app: { version: '1.0.0', dir: 'apps/web' },
              web: { version: '1.0.0', dir: 'apps/web' },
            },
            branch: 'main',
          },
          { dir: await createTempDir() },
        ),
      ).rejects.toThrow(/both resolve to the directory "apps\/web"/);
    });
  });
});
