import type { AppliedReleaseFiles } from '../../shared/types/release.js';
import type { Command } from 'commander';
import { NOTHING_TO_RELEASE_MESSAGE } from '../../shared/constants/nothing-to-release-message.js';
import { VERSION_HELP_EXAMPLES } from './version-help-examples.js';
import { buildVersionReport } from '../../domain/reports/index.js';
import {
  ReleaseRollbackError,
  executeReleasePlan,
} from '../../workflows/apply-release-plan/index.js';
import { exitProcess, getWorkspaceRoot } from '../../effects/process/index.js';
import {
  filePath,
  formatConfigLoadFailure,
  formatFatalError,
  formatFatalMessage,
  formatHelpExamples,
  formatProblemGroup,
  formatReleasePlanSummary,
  toErrorMessage,
} from '../../domain/formatting/index.js';
import { loadConfig } from '../../effects/config/index.js';
import { logger } from '../../effects/terminal/index.js';
import { prepareReleasePlanForCurrentBranch } from '../../workflows/current-branch-release-plan/index.js';

type Args = {
  flows?: string[];
  json?: boolean;
};

export function registerVersionCommand(program: Command) {
  program
    .command('version')
    .description(
      'Update package versions and CHANGELOG.md files based on unreleased changesets.',
    )
    .option<string[]>(
      '-f, --flows <flows>',
      'Comma separated list of flows to version. By default versions all release flows. The current branch must be a release branch of every selected flow.',
      (value) => value.split(','),
    )
    .option('--json', 'Print the applied release as JSON to stdout.')
    .addHelpText('after', formatHelpExamples(VERSION_HELP_EXAMPLES))
    .action(async (cmd: Args) => {
      const workspaceRoot = getWorkspaceRoot();
      const loaded = await loadConfig(workspaceRoot);
      if (!('config' in loaded)) {
        for (const message of formatConfigLoadFailure(loaded, workspaceRoot))
          logger.error(message);
        exitProcess(1);
      }
      const { config, flowStates } = loaded;

      const outcome = await prepareReleasePlanForCurrentBranch(
        config,
        flowStates,
        cmd.flows,
        'version',
      );
      if ('problem' in outcome) {
        logger.error(formatFatalError(outcome.problem, workspaceRoot));
        exitProcess(1);
      }
      if ('problemGroups' in outcome) {
        for (const group of outcome.problemGroups) {
          logger.error(formatProblemGroup(group, workspaceRoot));
        }
        exitProcess(1);
      }

      const {
        flows,
        currentBranch,
        packagesState,
        releasePlan,
        changesetsReleasePlan,
        packageBumps,
      } = outcome;

      const printJsonReport = (appliedFiles?: AppliedReleaseFiles) => {
        const report = buildVersionReport({
          branch: currentBranch,
          flows,
          config,
          releasePlan,
          changesetsReleasePlan,
          packageBumps,
          appliedFiles,
          workspaceRoot,
        });

        logger.info(JSON.stringify(report, null, 2));
      };

      if (Object.keys(releasePlan.packagesToRelease).length === 0) {
        if (cmd.json) {
          printJsonReport();
        } else {
          logger.info(NOTHING_TO_RELEASE_MESSAGE);
        }
        return;
      }

      let appliedFiles: AppliedReleaseFiles;

      try {
        appliedFiles = await executeReleasePlan(packagesState, releasePlan);
      } catch (error) {
        logger.error(
          formatFatalMessage(
            `Release failed: ${formatReleaseFailure(error, workspaceRoot)}`,
          ),
        );
        exitProcess(1);
      }

      if (cmd.json) {
        printJsonReport(appliedFiles);
        return;
      }

      logger.info(
        formatReleasePlanSummary(releasePlan, changesetsReleasePlan, config),
      );
    });
}

/**
 * What went wrong while applying the release. After a rollback that left
 * files behind, names them relative to `workspaceRoot`, then the error that
 * started the rollback.
 */
function formatReleaseFailure(error: unknown, workspaceRoot: string): string {
  if (!(error instanceof ReleaseRollbackError)) {
    return toErrorMessage(error);
  }

  const paths = error.unrestoredFilePaths
    .map((unrestoredFilePath) => filePath(unrestoredFilePath, workspaceRoot))
    .join(', ');

  return `Rollback could not restore the following file(s), which may now be in an inconsistent state and need manual review: ${paths}. Original error: ${toErrorMessage(error.cause)}`;
}
