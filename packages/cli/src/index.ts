#!/usr/bin/env node
import { program } from 'commander';
import { registerChangesetCommand } from './commands/changeset/register-changeset-command.js';
import { registerInitCommand } from './commands/init/register-init-command.js';
import { registerPublishCommand } from './commands/publish/register-publish-command.js';
import { registerPublishSnapshotCommand } from './commands/publish-snapshot/register-publish-snapshot-command.js';
import { registerStatusCommand } from './commands/status/register-status-command.js';
import { registerValidateCommand } from './commands/validate/register-validate-command.js';
import { registerVersionCommand } from './commands/version/register-version-command.js';
import { exitOnCancelledPrompt, logger } from './effects/terminal/index.js';
import {
  formatFatalMessage,
  formatUnexpectedError,
  disableColor,
} from './domain/formatting/index.js';
import {
  exitProcess,
  getProcessArgv,
  isColorDisabled,
  readPackageIdentity,
} from './effects/process/index.js';

/** The program-level flag accepted by every command. */
const NO_INTERACTIVE_OPTION = '--no-interactive';

if (isColorDisabled()) disableColor();

const PKG_JSON = readPackageIdentity();

program
  .name('versionflow')
  .description('CLI tool to help manage versioning and release flows')
  .version(PKG_JSON.version, '-v, --version')
  // List program options such as --no-interactive in each command's --help too.
  .configureHelp({ showGlobalOptions: true })
  // Commander recognises program options before and after the subcommand, so
  // `versionflow --no-interactive status` and `versionflow status
  // --no-interactive` both work.
  .option(
    NO_INTERACTIVE_OPTION,
    'Never prompt, even in a terminal: whatever the flags leave open is reported as an error. Implied when the CI environment variable is set.',
  );

registerChangesetCommand(program);
registerInitCommand(program);
registerPublishCommand(program);
registerPublishSnapshotCommand(program);
registerVersionCommand(program);
registerStatusCommand(program);
registerValidateCommand(program);

// Commands let Ctrl-C at a prompt propagate; it becomes exit 130 here.
// Anything it rethrows is unexpected: print one formatted line, exit 1.
await program
  .parseAsync(getProcessArgv())
  .catch(exitOnCancelledPrompt)
  .catch((error: unknown) => {
    logger.error(formatFatalMessage(formatUnexpectedError(error)));
    exitProcess(1);
  });
