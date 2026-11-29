import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';
import type { Repo } from '@versionflow/test-fixtures/repo';
import { createRepo } from '@versionflow/test-fixtures/repo';

/**
 * A repo on `main` whose one package, `app` at 1.0.0, is private and belongs
 * to the stable flow `stable`; `overrides` replaces parts of that spec.
 */
export function createPrivateAppRepo(
  overrides: Partial<FixtureSpec> = {},
): Promise<Repo> {
  return createRepo({
    packages: { app: { version: '1.0.0', private: true } },
    flows: {
      stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
    },
    branch: 'main',
    ...overrides,
  });
}
