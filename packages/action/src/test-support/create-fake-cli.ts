import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { CliRunner } from '../shared/types/cli-runner.js';
import type { PublishReport } from '../shared/types/publish-report.js';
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
 * and reports no releases. `publish` tags HEAD with each tag `publishReport`
 * lists as created and returns that report; without one it rejects.
 */
export function createFakeCli(
  repo: { dir: string; git(...args: string[]): Promise<string> },
  release:
    | {
        report: VersionReport;
        writes: Record<string, string>;
        removes: string[];
      }
    | 'nothing',
  publishReport?: PublishReport,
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
    async publish() {
      if (!publishReport) throw new Error('The fake CLI does not publish.');
      for (const { name, outcome } of publishReport.gitTags) {
        if (outcome === 'created') await repo.git('tag', name);
      }
      return publishReport.success
        ? { exitCode: 0, report: publishReport, output: '' }
        : {
            exitCode: 1,
            report: publishReport,
            output: 'The fake CLI failed.',
          };
    },
  };
}
