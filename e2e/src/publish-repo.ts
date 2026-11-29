import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';
import type { Repo } from '@versionflow/test-fixtures/repo';
import { UNREACHABLE_REGISTRY_URL } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';
import { registryUrl } from './registry/registry-url.js';

/**
 * A fixture pointed to the run's Verdaccio instance
 */
export function createPublishRepo(
  spec: Omit<FixtureSpec, 'registryUrl'>,
): Promise<Repo> {
  return createRepo({ ...spec, registryUrl: registryUrl() });
}

/**
 * A fixture pointed at a registry URL that is not listening
 */
export function createUnreachableRegistryRepo(
  spec: Omit<FixtureSpec, 'registryUrl'>,
): Promise<Repo> {
  return createRepo({ ...spec, registryUrl: UNREACHABLE_REGISTRY_URL });
}
