import { describe, expect, it } from 'vitest';

import { createPublishRepo } from '../../../src/publish-repo.js';
import { registryUrl } from '../../../src/registry/registry-url.js';

describe('publish — registry reporting', () => {
  it('names the registry it resolved from the repo .npmrc', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.0.0' }, lib: { version: '1.0.0' } },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'lib'],
          releaseBranch: 'main',
        },
      },
      branch: 'main',
    });

    const result = await repo.run(['publish', '--dry-run']);

    expect(result.exitCode).toBe(0);
    // One shared registry is stated once, not repeated per package.
    expect(result.stdout).toContain(`Registry: ${registryUrl()}`);
  });

  it('names the registry a package overrides in its publishConfig', async () => {
    const overrideRegistry = 'https://npm.pkg.github.com/';

    const repo = await createPublishRepo({
      packages: {
        app: { version: '1.0.0' },
        lib: { version: '1.0.0', publishRegistry: overrideRegistry },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'lib'],
          releaseBranch: 'main',
        },
      },
      branch: 'main',
    });

    const result = await repo.run(['publish', '--dry-run']);

    expect(result.exitCode).toBe(0);

    const lines = result.stdout.split('\n');
    const appRow = lines.find((line) => line.includes(repo.packageName('app')));
    const libRow = lines.find((line) => line.includes(repo.packageName('lib')));

    // Registries differ, so each package carries its own.
    expect(result.stdout).not.toContain('Registry:');
    expect(appRow).toContain(registryUrl());
    expect(libRow).toContain(overrideRegistry);
  });
});
