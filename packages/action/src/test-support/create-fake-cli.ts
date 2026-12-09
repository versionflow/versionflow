import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { CliRunner } from '../shared/types/cli-runner.js';
import type { VersionReport } from '../shared/types/version-report.js';

const EMPTY_REPORT: VersionReport = {
  hasReleases: false,
  flows: [],
  packageJsonFiles: [],
  changelogFiles: [],
  flowStateFiles: [],
  removedChangesetFiles: [],
};

/**
 * A CLI whose `version` applies `writes` (contents by path) and `removes` to
 * the working tree of `repo` and returns `report`; `'nothing'` changes nothing
 * and reports no releases. `publish` rejects.
 */
export function createFakeCli(
  repo: { dir: string },
  release:
    | {
        report: VersionReport;
        writes: Record<string, string>;
        removes: string[];
      }
    | 'nothing',
): CliRunner {
  return {
    async version() {
      if (release === 'nothing') return { ok: true, report: EMPTY_REPORT };
      for (const [file, contents] of Object.entries(release.writes)) {
        const target = path.join(repo.dir, file);
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, contents, 'utf-8');
      }
      for (const file of release.removes) {
        await rm(path.join(repo.dir, file));
      }
      return { ok: true, report: release.report };
    },
    publish() {
      return Promise.reject(new Error('The fake CLI does not publish.'));
    },
  };
}
