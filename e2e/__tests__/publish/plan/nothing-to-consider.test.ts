import { describe, expect, it } from 'vitest';

import { createPublishRepo } from '../../../src/publish-repo.js';

describe('publish — nothing to consider', () => {
  it('does not claim packages are already published when every one was skipped as private', async () => {
    const repo = await createPublishRepo({
      packages: {
        service: { version: '1.0.0', private: true },
        worker: { version: '1.0.0', private: true },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['service', 'worker'],
          releaseBranch: 'main',
        },
      },
      branch: 'main',
    });

    const result = await repo.run(['publish', '--dry-run']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).not.toContain('already published');
    expect(result.stdout).toContain('no publishable packages');
    expect(result.stdout).toContain('stable');
  });
});
