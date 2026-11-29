import type { Repo } from '@versionflow/test-fixtures/repo';
import { createRepo } from '@versionflow/test-fixtures/repo';

/**
 * A repo on `branch` whose stable flow `stable` (released from `main`) links
 * `app` at 1.0.0 and `ui` at 2.0.0 with `sameVersionPackages`.
 */
export function createDriftedRepo(branch = 'main'): Promise<Repo> {
  return createRepo({
    packages: { app: { version: '1.0.0' }, ui: { version: '2.0.0' } },
    flows: {
      stable: {
        type: 'stable',
        include: ['app', 'ui'],
        releaseBranch: 'main',
        sameVersionPackages: [['app', 'ui']],
      },
    },
    branch,
  });
}
