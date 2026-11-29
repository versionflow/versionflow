import { describe, expect, it } from 'vitest';

import type { FixtureFlows } from '@versionflow/test-fixtures/fixture';
import { createPublishRepo } from '../../../src/publish-repo.js';
import { distTags } from '../../../src/registry/dist-tags.js';

const FLOWS: FixtureFlows = {
  main: {
    type: 'prerelease',
    include: ['app'],
    stableReleaseBranch: 'main',
    prereleaseStages: { next: { tag: 'next', releaseBranch: 'release/next' } },
  },
};

describe('publish — dist tags', () => {
  it('warns that a first prerelease publish also moves latest', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.1.0-next.0' } },
      flows: FLOWS,
      branch: 'main',
    });

    await repo.checkout('release/next');

    const result = await repo.run(['publish', '--yes']);
    const name = repo.packageName('app');

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain(
      `! ${name} has never been published, so publishing it under next also points latest at 1.1.0-next.0.`,
    );
    expect(await distTags(name)).toMatchObject({
      latest: '1.1.0-next.0',
      next: '1.1.0-next.0',
    });
  });

  it('does not warn about a first publish under latest', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.1.0' } },
      flows: FLOWS,
      branch: 'main',
    });

    const result = await repo.run(['publish', '--dry-run']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).not.toContain('has never been published');
  });

  it('publishes a stable release under latest', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.1.0' } },
      flows: FLOWS,
      branch: 'main',
    });

    const result = await repo.run(['publish', '--yes']);

    expect(result.exitCode).toBe(0);
    expect(await distTags(repo.packageName('app'))).toMatchObject({
      latest: '1.1.0',
    });
  });
});
