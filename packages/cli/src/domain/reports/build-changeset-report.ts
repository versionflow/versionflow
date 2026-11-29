import type { ChangesetReport } from './changeset-report.js';
import type { WrittenChangeset } from '../../shared/types/changeset.js';
import { buildReportChangeset } from './build-report-changeset.js';
import { toReportFilePath } from './to-report-file-path.js';

/**
 * Map the changesets one `changeset` run wrote to the `changeset --json`
 * document. Pure: everything it reports comes from its arguments.
 *
 * @param input.written In the order they were written (config flow order)
 * @param input.workspaceRoot File paths are reported relative to it
 */
export function buildChangesetReport(input: {
  written: WrittenChangeset[];
  workspaceRoot: string;
}): ChangesetReport {
  return {
    changesets: input.written.map(({ flow, changeset }) => ({
      flow,
      ...buildReportChangeset(
        changeset,
        toReportFilePath(input.workspaceRoot, changeset.absoluteFilePath),
      ),
    })),
  };
}
