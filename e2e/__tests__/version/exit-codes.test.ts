import { describe, expect, it } from 'vitest';

import { createRepo } from '@versionflow/test-fixtures/repo';

// A usage error exits 1. The exit codes of the other outcomes are pinned in
// `__tests__/characterization`.
describe('version — exit codes', () => {
  it('exits 1 on a flag missing its argument', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: {
        stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
      },
      branch: 'main',
    });

    const result = await repo.run(['version', '--flows']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('argument missing');
  });
});
