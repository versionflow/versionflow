import { describe, expect, it } from 'vitest';

import type { Repo } from '@versionflow/test-fixtures/repo';
import { createRepo } from '@versionflow/test-fixtures/repo';

const ANSI_ESCAPE = '\u001b[';

function createRepoWithPendingChangeset(): Promise<Repo> {
  return createRepo({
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
  });
}

/**
 * stdout and stderr are pipes here, so color only appears when forced.
 * Forcing it is the hardest case for NO_COLOR.
 */
describe('status — NO_COLOR', () => {
  it('keeps errors on stderr free of ANSI codes', async () => {
    const repo = await createRepoWithPendingChangeset();

    const result = await repo.run(['status', '--flows', 'nope'], {
      FORCE_COLOR: '1',
      NO_COLOR: '1',
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('nope');
    expect(result.stderr).not.toContain(ANSI_ESCAPE);
  });
});
