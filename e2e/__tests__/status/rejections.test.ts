import { describe, expect, it } from 'vitest';

import { createRepo } from '@versionflow/test-fixtures/repo';

describe('status — rejections', () => {
  it('refuses to run from a branch no flow releases from', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      branch: 'feature/thing',
    });

    const result = await repo.run(['status', '--json']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('Cannot run "status"');
    expect(result.stdout).toBe('');
  });
});
