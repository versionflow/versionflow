import { NOTHING_TO_RELEASE_MESSAGE } from '../../shared/constants/nothing-to-release-message.js';
import { STATUS_OPTION } from '../../shared/constants/status-option.js';
import type { Command } from 'commander';
import {
  branchName,
  commandName,
  formatConfigLoadFailure,
  formatFatalError,
  formatHelpExamples,
  formatOptionProblems,
  formatProblemGroup,
  formatReleasePlanSummary,
} from '../../domain/formatting/index.js';
import { STATUS_HELP_EXAMPLES } from './status-help-examples.js';
import { buildStatusReport } from '../../domain/reports/index.js';
import { exitProcess, getWorkspaceRoot } from '../../effects/process/index.js';
import { loadConfig } from '../../effects/config/index.js';
import { logger } from '../../effects/terminal/index.js';
import { prepareReleasePlanForCurrentBranch } from '../../workflows/current-branch-release-plan/index.js';
import { resolveStatusBranch } from './resolve-status-branch.js';

type Args = {
  flows?: string[];
  branch?: string;
  json?: boolean;
};

export function registerStatusCommand(program: Command) {
  program
    .command('status')
    .description(
      'Preview what "versionflow version" would do on the current branch, or on the branch given with --branch: pending changesets and the new version of each package. Writes nothing.',
    )
    .option<string[]>(
      '-f, --flows <flows>',
      'Comma separated list of flows to preview. By default previews all release flows.',
      (value) => value.split(','),
    )
    .option(
      `${STATUS_OPTION.branch} <name>`,
      'Preview as if on this branch instead of the current one. Reads the working tree as it is. The branch does not have to exist.',
    )
    .option('--json', 'Print the preview as JSON to stdout.')
    .addHelpText('after', formatHelpExamples(STATUS_HELP_EXAMPLES))
    .action(async (cmd: Args) => {
      const resolvedBranch = resolveStatusBranch(cmd.branch);

      if ('problems' in resolvedBranch) {
        logger.error(formatOptionProblems(resolvedBranch.problems));
        exitProcess(1);
      }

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
        'status',
        resolvedBranch.branch,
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
        releasePlan,
        changesetsReleasePlan,
        packageBumps,
      } = outcome;

      const report = buildStatusReport({
        branch: currentBranch,
        flows,
        config,
        releasePlan,
        changesetsReleasePlan,
        packageBumps,
        workspaceRoot,
      });

      if (cmd.json) {
        logger.info(JSON.stringify(report, null, 2));
        return;
      }

      const branchNote =
        resolvedBranch.branch === undefined
          ? ''
          : `Previewing as branch "${branchName(resolvedBranch.branch)}".\n`;

      if (report.hasReleases) {
        logger.info(
          `${branchNote}Release preview — nothing has been written. Run "${commandName('versionflow version')}" to apply it.\n\n${formatReleasePlanSummary(releasePlan, changesetsReleasePlan, config)}`,
        );
        return;
      }

      const hasPendingChangesets = report.flows.some(
        (flow) => flow.pendingChangesets.length > 0,
      );

      if (!hasPendingChangesets) {
        logger.info(`${branchNote}${NOTHING_TO_RELEASE_MESSAGE}`);
        return;
      }

      // Changesets excluded from the changelog release nothing, but a preview
      // should still show what is sitting there. `version` stops before
      // removing anything when nothing releases, so no removals are listed.
      const summary = formatReleasePlanSummary(
        { ...releasePlan, changesetPathsToRemove: [] },
        changesetsReleasePlan,
        config,
      );

      logger.info(`${branchNote}${NOTHING_TO_RELEASE_MESSAGE}\n\n${summary}`);
    });
}
