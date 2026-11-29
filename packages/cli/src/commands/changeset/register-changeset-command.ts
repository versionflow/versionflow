import type { ChangedPackages } from '../../shared/types/changed-packages.js';
import type { ChangesetFlags } from './changeset-flags.js';
import type { Command } from 'commander';
import type { GlobalOptions } from '../../shared/types/global-options.js';
import { CHANGESET_OPTION } from './changeset-option.js';
import { PACKAGES_OPTION_SEPARATOR } from '../../shared/constants/packages-option-separator.js';
import { CHANGESET_HELP_EXAMPLES } from './changeset-help-examples.js';
import { buildChangesetReport } from '../../domain/reports/index.js';
import { detectChangedPackages } from '../../workflows/detect-changed-packages/index.js';
import {
  filePath,
  formatChangedPackagesHint,
  formatConfigLoadFailure,
  formatHelpExamples,
  formatOptionProblems,
} from '../../domain/formatting/index.js';
import { findMissingChangesetAnswers } from './find-missing-changeset-answers.js';
import { readWorkspacePackages } from '../../effects/workspace/index.js';
import { loadConfig } from '../../effects/config/index.js';
import {
  canPrompt,
  exitProcess,
  getWorkspaceRoot,
} from '../../effects/process/index.js';
import { logger } from '../../effects/terminal/index.js';
import { promptAddChangeset } from './prompts/prompt-add-changeset.js';
import { promptConfirmChangeset } from './prompts/prompt-confirm-changeset.js';
import { promptConfirmMajorBump } from './prompts/prompt-confirm-major-bump.js';
import { resolveChangesetFlags } from './resolve-changeset-flags.js';
import { writeChangesetFiles } from './write-changeset-files.js';

export function registerChangesetCommand(program: Command) {
  program
    .command('changeset')
    .description(
      'Create a changeset. Any flag not provided is asked interactively, or reported as missing when prompts are off (no terminal, CI, or --no-interactive).',
    )
    .option<string[]>(
      `${CHANGESET_OPTION.packages} <packages>`,
      'Comma separated list of packages to include.',
      (value, previous: string[] | undefined) => [
        ...(previous ?? []),
        ...value.split(PACKAGES_OPTION_SEPARATOR),
      ],
    )
    .option(
      `${CHANGESET_OPTION.message} <message>`,
      'Short description of the change.',
    )
    .option(
      `${CHANGESET_OPTION.preset} <preset>`,
      'Change preset from config.json that supplies the bump type and changelog label.',
    )
    .option(
      `${CHANGESET_OPTION.bump} <bumpType>`,
      'Version bump type: patch, minor or major.',
    )
    .option(`${CHANGESET_OPTION.label} <label>`, 'Changelog category label.')
    .option(
      CHANGESET_OPTION.excludeFromChangelog,
      'Exclude the change from the changelog: no version bump, nothing added to CHANGELOG.md.',
    )
    .option(
      CHANGESET_OPTION.json,
      'Print the written changeset(s) as JSON to stdout.',
    )
    .addHelpText('after', formatHelpExamples(CHANGESET_HELP_EXAMPLES))
    .action(async (flags: ChangesetFlags, command: Command) => {
      const workspaceRoot = getWorkspaceRoot();
      const loaded = await loadConfig(workspaceRoot);
      if (!('config' in loaded)) {
        for (const message of formatConfigLoadFailure(loaded, workspaceRoot))
          logger.error(message);
        exitProcess(1);
      }
      const { config } = loaded;
      // The workspace is only consulted to validate `--packages`; the
      // interactive path must not scan it outside the never-exiting suggestions.
      const workspacePackageNames =
        flags.packages === undefined
          ? []
          : Object.keys(await readWorkspacePackages(workspaceRoot));

      const resolved = resolveChangesetFlags(
        flags,
        config,
        workspacePackageNames,
      );

      if ('problems' in resolved) {
        logger.error(formatOptionProblems(resolved.problems));
        exitProcess(1);
      }

      if (!canPrompt(command.optsWithGlobals<GlobalOptions>().interactive)) {
        const missing = findMissingChangesetAnswers(resolved.answers);

        if (missing.length > 0) {
          logger.error(formatOptionProblems(missing));
          exitProcess(1);
        }
      }

      // Packages are the first question, so the suggestions are worked out
      // and their hint printed right before the prompts start.
      let changedPackages: ChangedPackages | undefined = undefined;

      if (resolved.answers.packages === undefined) {
        // Read only if git finds a repository, inside detection's own
        // never-throwing `try`: a failed read means no suggestions.
        changedPackages = await detectChangedPackages(config, () =>
          readWorkspacePackages(workspaceRoot),
        );
        const changedPackagesHint = formatChangedPackagesHint(changedPackages);
        if (changedPackagesHint !== undefined) logger.info(changedPackagesHint);
      }

      const { changeset, askedAnyQuestion, bumpTypeWasPrompted } =
        await promptAddChangeset(resolved.answers, { config, changedPackages });

      if (changeset.bumpType === 'major' && bumpTypeWasPrompted) {
        const confirmedMajor = await promptConfirmMajorBump();

        if (!confirmedMajor) {
          exitOnUserCancel();
        }
      }

      if (askedAnyQuestion) {
        const confirmedDetails = await promptConfirmChangeset();

        if (!confirmedDetails) {
          exitOnUserCancel();
        }
      }

      const written = await writeChangesetFiles(config, changeset);

      if (flags.json) {
        const report = buildChangesetReport({ written, workspaceRoot });

        logger.info(JSON.stringify(report, null, 2));
      } else {
        for (const { changeset: writtenChangeset } of written) {
          logger.info(
            `Changeset written at ${filePath(writtenChangeset.absoluteFilePath, workspaceRoot)}`,
          );
        }
      }
    });
}

/** Answering "no" at a confirmation is a decision, not a failure: exit 0. */
function exitOnUserCancel(): never {
  logger.info('Adding changeset cancelled by user');
  exitProcess(0);
}
