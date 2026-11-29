import { describe, expect, it } from 'vitest';

import { createPublishRepo } from '../../../src/publish-repo.js';
import { registryUrl } from '../../../src/registry/registry-url.js';

describe('publish — ordering and private packages', () => {
  it('publishes dependencies before their dependents', async () => {
    const repo = await createPublishRepo({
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
    });

    const result = await repo.run(['publish', '--yes']);

    expect(result.exitCode).toBe(0);

    const uiIndex = result.stdout.lastIndexOf(repo.packageName('ui'));
    const appIndex = result.stdout.lastIndexOf(repo.packageName('app'));

    expect(uiIndex).toBeGreaterThan(-1);
    expect(appIndex).toBeGreaterThan(-1);
    expect(uiIndex).toBeLessThan(appIndex);
  });

  it('never publishes a private package', async () => {
    const repo = await createPublishRepo({
      packages: {
        app: { version: '1.0.0' },
        service: { version: '1.0.0', private: true },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'service'],
          releaseBranch: 'main',
        },
      },
      branch: 'main',
    });

    const result = await repo.run(['publish', '--yes']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain(repo.packageName('app'));
    // The private package shows up only under the git tags it still gets.
    expect(result.stdout).not.toContain(`${repo.packageName('service')}  `);

    const response = await fetch(
      new URL(
        `/${repo.packageName('service').replace('/', '%2f')}`,
        registryUrl(),
      ),
    );

    expect(response.status).toBe(404);
  });
});
