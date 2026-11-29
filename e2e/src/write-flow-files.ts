import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import type { Repo } from '@versionflow/test-fixtures/repo';

/** File name to content, given the repo; `null` makes a directory of that name. */
export type FlowFiles = Record<string, ((repo: Repo) => string) | null>;

/** Writes `files` into `.versionflow/<flow>` of `repo`, in key order. */
export async function writeFlowFiles(
  repo: Repo,
  flow: string,
  files: FlowFiles,
): Promise<void> {
  const flowDir = path.join(repo.dir, '.versionflow', flow);
  await mkdir(flowDir, { recursive: true });
  for (const [fileName, content] of Object.entries(files)) {
    const filePath = path.join(flowDir, fileName);
    if (content === null) {
      await mkdir(filePath);
    } else {
      await writeFile(filePath, content(repo));
    }
  }
}
