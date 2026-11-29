import { readFile } from 'node:fs/promises';

/**
 * The `publish --report-file` contract as the e2e suite sees it. Declared here
 * rather than imported because the CLI package exports no types — and
 * asserting against an independent copy is the point of a contract test.
 */
export type PublishReport = {
  dryRun: boolean;
  cancelled: boolean;
  branch: string;
  success: boolean;
  packages: {
    name: string;
    flow: string;
    version: string;
    tag?: string;
    registry?: string;
    outcome:
      | 'published'
      | 'failed'
      | 'skipped'
      | 'pending'
      | 'alreadyPublished';
    error?: string;
  }[];
  /** Present on `publish` reports, omitted on `publish-snapshot` ones. */
  gitTags?: {
    name: string;
    package: string;
    flow: string;
    version: string;
    commit: string;
    outcome: 'created' | 'pending' | 'alreadyExists' | 'conflict' | 'failed';
    existingCommit?: string;
    error?: string;
  }[];
};

/**
 * Read and parse a report file. Throws if the file is missing or is not one
 * JSON document.
 */
export async function readPublishReport(
  absoluteFilePath: string,
): Promise<PublishReport> {
  return JSON.parse(await readFile(absoluteFilePath, 'utf8')) as PublishReport;
}
