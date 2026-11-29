import type { CommonProblem } from '@versionflow/config';
import type { PublishRun } from '../../shared/types/publish.js';
import type { PublishReport } from '../../domain/reports/index.js';
import { buildPublishReport } from '../../domain/reports/index.js';
import { isExitPromptError } from '../../effects/terminal/index.js';
import { makeDirectory, writeTextFile } from '../../effects/fs/index.js';
import path from 'node:path';
import { toErrorMessage } from '../../domain/formatting/index.js';

/**
 * The shared tail of the publish commands: run, turn a thrown error into a
 * returned problem, write the report file if asked, and say whether any
 * package or git tag failed. A report that cannot be written is returned
 * with its absolute path and the reason. Never logs or exits; Ctrl-C at a prompt is
 * rethrown.
 */
export async function completePublishRun({
  run,
  failurePrefix,
  dryRun,
  reportFile,
  getWorkspaceRoot,
}: {
  run: () => Promise<PublishRun>;
  failurePrefix: string;
  dryRun: boolean;
  reportFile: string | undefined;
  /**
   * Called only to resolve a relative `reportFile`, after the run. What it
   * throws propagates.
   */
  getWorkspaceRoot: () => string;
}): Promise<
  | { problem: CommonProblem }
  | { reportWriteFailure: { reportFilePath: string; reason: string } }
  | { hasFailures: boolean }
> {
  let result: PublishRun;

  try {
    result = await run();
  } catch (error) {
    // Ctrl-C at a prompt is not a failure; the entry point exits 130 for it.
    if (isExitPromptError(error)) {
      throw error;
    }

    return {
      problem: {
        message: `${failurePrefix}: ${toErrorMessage(error)}`,
      },
    };
  }

  // Every outcome the run reaches gets a report, a failed publish
  // included, so it is written before the failures are reported.
  if (reportFile !== undefined) {
    // Outside the write's try: a root that cannot be read is not a write
    // failure, and propagates.
    const reportFilePath = path.isAbsolute(reportFile)
      ? path.resolve(reportFile)
      : path.resolve(getWorkspaceRoot(), reportFile);

    try {
      await writePublishReportFile(
        reportFilePath,
        buildPublishReport({ ...result, dryRun }),
      );
    } catch (error) {
      return {
        reportWriteFailure: { reportFilePath, reason: toErrorMessage(error) },
      };
    }
  }

  const hasFailedPackages =
    result.results !== undefined && result.results.failed.length > 0;
  const hasFailedGitTags =
    result.gitTags?.some((tag) => tag.outcome === 'failed') ?? false;

  return { hasFailures: hasFailedPackages || hasFailedGitTags };
}

/**
 * Write the `publish --report-file` document, creating missing parent
 * directories and overwriting an existing file. Throws on failure.
 */
async function writePublishReportFile(
  absoluteFilePath: string,
  report: PublishReport,
): Promise<void> {
  await makeDirectory(path.dirname(absoluteFilePath));
  await writeTextFile(absoluteFilePath, `${JSON.stringify(report, null, 2)}\n`);
}
