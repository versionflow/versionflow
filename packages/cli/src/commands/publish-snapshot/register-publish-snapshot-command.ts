import { completePublishRun } from '../../workflows/publish-run/index.js';
import { exitProcess, getWorkspaceRoot } from '../../effects/process/index.js';
import type { Command } from 'commander';
import type { GlobalOptions } from '../../shared/types/global-options.js';
import type { PublishSnapshotFlags } from './publish-snapshot-flags.js';
import { PACKAGES_OPTION_SEPARATOR } from '../../shared/constants/packages-option-separator.js';
import { PUBLISH_SNAPSHOT_HELP_EXAMPLES } from './publish-snapshot-help-examples.js';
import {
  formatFatalMessage,
  formatHelpExamples,
  formatReportWriteFailure,
} from '../../domain/formatting/index.js';
import { logger } from '../../effects/terminal/index.js';
import { PUBLISH_SNAPSHOT_OPTION } from './publish-snapshot-option.js';
import { SNAPSHOT_PUBLISH_FAILURE_PREFIX } from './snapshot-publish-failure-prefix.js';
import { runPublishSnapshot } from './run-publish-snapshot.js';

export function registerPublishSnapshotCommand(program: Command) {
  program
    .command('publish-snapshot')
    .description(
      'Publish throwaway snapshot versions of the chosen packages to a snapshot registry. Changesets and the repo are left untouched.',
    )
    .option<string[]>(
      `${PUBLISH_SNAPSHOT_OPTION.packages} <packages>`,
      'Comma separated list of packages to publish.',
      (value, previous: string[] | undefined) => [
        ...(previous ?? []),
        ...value.split(PACKAGES_OPTION_SEPARATOR),
      ],
    )
    .option(
      `${PUBLISH_SNAPSHOT_OPTION.registry} <url>`,
      'Registry to publish the snapshot to.',
    )
    .option(
      `${PUBLISH_SNAPSHOT_OPTION.tag} <tag>`,
      'Dist-tag to publish the snapshot under.',
    )
    .option(
      PUBLISH_SNAPSHOT_OPTION.dryRun,
      'Print the publish plan and exit without publishing.',
    )
    .option(PUBLISH_SNAPSHOT_OPTION.yes, 'Skip the confirmation prompt.')
    .option(
      `${PUBLISH_SNAPSHOT_OPTION.reportFile} <path>`,
      'Write a JSON report of the run to this file.',
    )
    .addHelpText('after', formatHelpExamples(PUBLISH_SNAPSHOT_HELP_EXAMPLES))
    .action(async (flags: PublishSnapshotFlags, command: Command) => {
      const outcome = await completePublishRun({
        run: () =>
          runPublishSnapshot(
            flags,
            command.optsWithGlobals<GlobalOptions>().interactive,
          ),
        failurePrefix: SNAPSHOT_PUBLISH_FAILURE_PREFIX,
        dryRun: flags.dryRun === true,
        reportFile: flags.reportFile,
        getWorkspaceRoot,
      });
      if ('problem' in outcome) {
        // Message-only (see `completePublishRun`), so no root is read here.
        logger.error(formatFatalMessage(outcome.problem.message));
        exitProcess(1);
      }
      if ('reportWriteFailure' in outcome) {
        logger.error(
          formatFatalMessage(
            formatReportWriteFailure(
              outcome.reportWriteFailure,
              getWorkspaceRoot(),
            ),
          ),
        );
        exitProcess(1);
      }
      if (outcome.hasFailures) exitProcess(1);
    });
}
