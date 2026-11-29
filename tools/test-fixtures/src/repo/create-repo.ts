import type { FixtureSpec } from '../fixture/fixture-spec.js';
import type { Repo } from './repo.js';

import { buildFixture } from '../fixture/build-fixture.js';
import { createRepoFrom } from './repo.js';
import { createTempDir } from '../create-temp-dir.js';

/**
 * Build a fixture for the current test and clean it up when the test finishes.
 * Set VF_E2E_KEEP=1 to leave fixtures on disk for inspection after a failure.
 *
 * The temp directory is created, and its cleanup registered, before
 * `buildFixture` does any of its (fallible) work, so a fixture that fails to
 * build partway through — a bad spec, a failed git command, a disk error —
 * still gets its already-created directory removed instead of leaking under
 * the OS temp dir.
 */
export async function createRepo(spec: FixtureSpec): Promise<Repo> {
  const fixture = await buildFixture(spec, { dir: await createTempDir() });

  return createRepoFrom(fixture);
}
