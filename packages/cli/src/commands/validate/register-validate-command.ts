import type { Command } from 'commander';
import { VALIDATE_HELP_EXAMPLES } from './validate-help-examples.js';
import { buildValidateReport } from './build-validate-report.js';
import {
  formatHelpExamples,
  formatProblemGroup,
  formatValidateSuccess,
} from '../../domain/formatting/index.js';
import { logger } from '../../effects/terminal/index.js';
import { runValidate } from './run-validate.js';
import { getWorkspaceRoot, setExitCode } from '../../effects/process/index.js';

type Args = {
  json?: boolean;
};

export function registerValidateCommand(program: Command) {
  program
    .command('validate')
    .description(
      'Check the config, flow-state files and every changeset. Runs on any branch, never prompts and writes nothing. Exits 1 when anything is invalid.',
    )
    .option('--json', 'Print the result as JSON to stdout.')
    .addHelpText('after', formatHelpExamples(VALIDATE_HELP_EXAMPLES))
    .action(async (cmd: Args) => {
      const workspaceRoot = getWorkspaceRoot();
      const { problemGroups, changesetCount, flowCount } = await runValidate();
      const isValid = problemGroups.length === 0;

      if (cmd.json) {
        const report = buildValidateReport({ problemGroups, workspaceRoot });

        logger.info(JSON.stringify(report, null, 2));
      } else if (isValid) {
        logger.info(formatValidateSuccess(changesetCount, flowCount));
      } else {
        for (const group of problemGroups) {
          logger.error(formatProblemGroup(group, workspaceRoot));
        }
      }

      if (!isValid) {
        // Not `process.exit`: it can cut off a large JSON document piped to
        // another process before it is fully written.
        setExitCode(1);
      }
    });
}
