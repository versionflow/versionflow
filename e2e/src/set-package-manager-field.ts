import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import type { Repo } from '@versionflow/test-fixtures/repo';

/** Sets (or, with `undefined`, removes) the root `packageManager` field and commits. */
export async function setPackageManagerField(
  repo: Repo,
  value: string | undefined,
): Promise<void> {
  const file = path.join(repo.dir, 'package.json');
  const manifest = JSON.parse(await readFile(file, 'utf-8')) as Record<
    string,
    unknown
  >;
  if (value === undefined) {
    delete manifest['packageManager'];
  } else {
    manifest['packageManager'] = value;
  }
  await writeFile(file, `${JSON.stringify(manifest, null, 2)}\n`);
  await repo.git(['commit', '-qam', 'pm']);
}
