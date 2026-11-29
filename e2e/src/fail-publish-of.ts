import { writeFile } from 'node:fs/promises';
import path from 'node:path';

import type { Repo } from '@versionflow/test-fixtures/repo';

/**
 * Makes one package's publish fail before it reaches the registry, with a
 * `prepublishOnly` script that exits 1, and commits. The package lives at
 * `packages/<shortName>`.
 */
export async function failPublishOf(
  repo: Repo,
  shortName: string,
): Promise<void> {
  const pkgJson = await repo.pkgJson(shortName);

  await writeFile(
    path.join(repo.dir, 'packages', shortName, 'package.json'),
    `${JSON.stringify({ ...pkgJson, scripts: { prepublishOnly: 'exit 1' } }, null, 2)}\n`,
  );
  await repo.git(['commit', '-am', `break ${shortName} publish`]);
}
