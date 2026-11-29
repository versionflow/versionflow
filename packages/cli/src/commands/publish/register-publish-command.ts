import { completePublishRun } from '../../workflows/publish-run/index.js';
import { exitProcess, getWorkspaceRoot } from '../../effects/process/index.js';
import type { Command } from 'commander';
import type { GlobalOptions } from '../../shared/types/global-options.js';
import { PUBLISH_HELP_EXAMPLES } from './publish-help-examples.js';
import {
  formatFatalMessage,
  formatHelpExamples,
  formatReportWriteFailure,
} from '../../domain/formatting/index.js';
import { logger } from '../../effects/terminal/index.js';
import { PUBLISH_FAILURE_PREFIX } from './publish-failure-prefix.js';
import { PUBLISH_OPTION } from './publish-option.js';
import { runPublish } from './run-publish.js';

type Args = {
  flows?: string[];
  dryRun?: boolean;
  yes?: boolean;
  reportFile?: string;
};

export function registerPublishCommand(program: Command) {
  program
    .command('publish')
    .description('Publish packages to NPM or another configured registry.')
    .option<string[]>(
      '-f, --flows <flows>',
      'Comma separated list of flows to publish. By default publishes packages from all release flows.',
      (value) => value.split(','),
    )
    .option(
      PUBLISH_OPTION.dryRun,
      'Print the publish plan and the git tags it would create, then exit without publishing or tagging.',
    )
    .option(PUBLISH_OPTION.yes, 'Skip the confirmation prompt.')
    .option(
      `${PUBLISH_OPTION.reportFile} <path>`,
      'Write a JSON report of the run to this file.',
    )
    .addHelpText('after', formatHelpExamples(PUBLISH_HELP_EXAMPLES))
    .action(async (cmd: Args, command: Command) => {
      const outcome = await completePublishRun({
        run: () =>
          runPublish({
            flows: cmd.flows,
            dryRun: cmd.dryRun === true,
            yes: cmd.yes === true,
            interactive: command.optsWithGlobals<GlobalOptions>().interactive,
          }),
        failurePrefix: PUBLISH_FAILURE_PREFIX,
        dryRun: cmd.dryRun === true,
        reportFile: cmd.reportFile,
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
