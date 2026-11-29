import { describe, expect, it } from 'vitest';

import type { FixtureFlows } from '@versionflow/test-fixtures/fixture';
import { createPublishRepo } from '../../../src/publish-repo.js';
import { distTags } from '../../../src/registry/dist-tags.js';
import { SNAPSHOT_VERSION } from '../../../src/snapshot-version.js';
import { registryUrl } from '../../../src/registry/registry-url.js';

const FLOWS: FixtureFlows = {
  stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
};

describe('publish-snapshot — dist tags', () => {
  it('publishes under the snapshot tag and leaves latest alone', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.0.0' } },
      flows: FLOWS,
      branch: 'main',
    });
    const name = repo.packageName('app');

    expect((await repo.run(['publish', '--yes'])).exitCode).toBe(0);

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      name,
      '--registry',
      registryUrl(),
      '--yes',
    ]);

    expect(result.exitCode).toBe(0);

    const tags = await distTags(name);

    expect(tags).toEqual({
      latest: '1.0.0',
      snapshot: expect.stringMatching(SNAPSHOT_VERSION) as string,
    });
  });

  it('warns that a first publish also moves latest, and still publishes', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.0.0' } },
      flows: FLOWS,
      branch: 'main',
    });
    const name = repo.packageName('app');

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      name,
      '--registry',
      registryUrl(),
      '--yes',
    ]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain(
      `! ${name} has never been published, so publishing it under snapshot also points latest at 0.0.0-`,
    );

    const tags = await distTags(name);

    expect(tags['latest']).toBe(tags['snapshot']);
  });

  it('does not warn once the package is on the registry', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.0.0' } },
      flows: FLOWS,
      branch: 'main',
    });
    const name = repo.packageName('app');

    expect((await repo.run(['publish', '--yes'])).exitCode).toBe(0);

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      name,
      '--registry',
      registryUrl(),
      '--dry-run',
    ]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).not.toContain('has never been published');
  });

  it('uses --tag', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.0.0' } },
      flows: FLOWS,
      branch: 'main',
    });

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      repo.packageName('app'),
      '--registry',
      registryUrl(),
      '--tag',
      'pr-12',
      '--yes',
    ]);

    expect(result.exitCode).toBe(0);
    // Verdaccio also points `latest` at a package's very first version, so
    // only the requested tag is asserted here; the test above covers `latest`.
    const tags = await distTags(repo.packageName('app'));

    expect(tags).toMatchObject({
      'pr-12': expect.stringMatching(SNAPSHOT_VERSION) as string,
    });
    expect(tags).not.toHaveProperty('snapshot');
  });

  it('uses snapshot.tag from the config when no flag is given', async () => {
    const repo = await createPublishRepo({
      packages: { app: { version: '1.0.0' } },
      flows: FLOWS,
      snapshot: { tag: 'preview' },
      branch: 'main',
    });

    const result = await repo.run([
      'publish-snapshot',
      '--packages',
      repo.packageName('app'),
      '--registry',
      registryUrl(),
      '--yes',
    ]);

    expect(result.exitCode).toBe(0);
    expect(await distTags(repo.packageName('app'))).toHaveProperty('preview');
  });
});
