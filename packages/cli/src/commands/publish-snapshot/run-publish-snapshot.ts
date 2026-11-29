import type { PublishRun } from '../../shared/types/publish.js';
import type { PublishSnapshotFlags } from './publish-snapshot-flags.js';
import { DRY_RUN_MESSAGE } from '../../shared/constants/dry-run-message.js';
import { PUBLISH_CANCELLED_MESSAGE } from '../../shared/constants/publish-cancelled-message.js';
import {
  createSnapshotVersion,
  isSnapshotSelectable,
  prepareSnapshotPublishPlan,
} from '../../domain/snapshot/index.js';
import { detectChangedPackages } from '../../workflows/detect-changed-packages/index.js';
import { detectPackageManager } from '../../effects/package-manager/index.js';
import {
  canPrompt,
  exitProcess,
  getWorkspaceRoot,
} from '../../effects/process/index.js';
import { executePublishPlan } from '../../workflows/publish-run/index.js';
import { findNeverPublishedPackages } from './find-never-published-packages.js';
import {
  filePath,
  formatChangedPackagesHint,
  formatConfigLoadFailure,
  formatFatalError,
  formatFatalMessage,
  formatFirstPublishWarnings,
  formatOptionProblems,
  formatPublishPlanProblem,
  formatPublishPlanSummary,
  formatPublishResults,
  toErrorMessage,
} from '../../domain/formatting/index.js';
import { readWorkspacePackages } from '../../effects/workspace/index.js';
import { loadConfig } from '../../effects/config/index.js';
import { logger } from '../../effects/terminal/index.js';
import { promptConfirmPublish } from '../../prompts/prompt-confirm-publish.js';
import { promptSelectWorkspacePackages } from '../../prompts/prompt-select-workspace-packages.js';
import { readCurrentBranch } from '../../effects/git/index.js';
import { SNAPSHOT_PUBLISH_FAILURE_PREFIX } from './snapshot-publish-failure-prefix.js';
import { resolvePublishSnapshotFlags } from './resolve-publish-snapshot-flags.js';
import type { PublishResults } from '../../shared/types/publish.js';
import {
  SnapshotRestoreError,
  withSnapshotPackageJsons,
} from '../../workflows/snapshot-package-jsons/index.js';

/**
 * Plan and, unless this is a dry run or the user declines, publish snapshot
 * versions of the chosen packages, logging as it goes. Throws on any error
 * before an outcome is reached.
 */
export async function runPublishSnapshot(
  flags: PublishSnapshotFlags,
  interactiveOption: boolean,
): Promise<PublishRun> {
  const workspaceRoot = getWorkspaceRoot();
  const loaded = await loadConfig(workspaceRoot);
  if (!('config' in loaded)) {
    for (const message of formatConfigLoadFailure(loaded, workspaceRoot))
      logger.error(message);
    exitProcess(1);
  }
  const { config } = loaded;
  const packagesState = await readWorkspacePackages(workspaceRoot);

  const resolved = resolvePublishSnapshotFlags({
    flags,
    config,
    packagesState,
    interactive: canPrompt(interactiveOption),
    workspaceRoot,
  });

  if ('problems' in resolved) {
    logger.error(formatOptionProblems(resolved.problems));
    exitProcess(1);
  }

  const { registryUrl, tag } = resolved.options;
  const current = await readCurrentBranch({ blockTimeout: false });
  if ('problem' in current) {
    logger.error(formatFatalError(current.problem, workspaceRoot));
    exitProcess(1);
  }
  const branch = current.branch;
  const snapshotVersion = createSnapshotVersion(new Date());

  let packageNames = resolved.options.packages;

  if (packageNames === undefined) {
    const isSelectable = (packageName: string) =>
      isSnapshotSelectable({ packageName, config, packagesState });

    // Nothing to offer is "nothing to do", as in `publish`: exit 0, not an
    // error. Packages named with `--packages` are validated one by one instead.
    if (!Object.keys(packagesState).some(isSelectable)) {
      logger.info(
        'Nothing to publish — no package in the release flows can be snapshotted. Private packages are never published.',
      );
      return {
        branch,
        plan: { packagesToPublish: [], alreadyPublished: [] },
        cancelled: false,
      };
    }

    const changedPackages = await detectChangedPackages(config, () =>
      Promise.resolve(packagesState),
    );
    const changedPackagesHint = formatChangedPackagesHint(changedPackages);
    if (changedPackagesHint !== undefined) logger.info(changedPackagesHint);

    packageNames = await promptSelectWorkspacePackages({
      message: 'Select packages to publish as a snapshot',
      config,
      changedPackages,
      isSelectable,
    });
  }

  const snapshotPlanned = prepareSnapshotPublishPlan({
    packageNames,
    config,
    packagesState,
    snapshotVersion,
    registryUrl,
    tag,
  });
  if ('problem' in snapshotPlanned) {
    // Reported as a failed snapshot publish: nothing else is printed and no
    // report file follows.
    logger.error(
      formatFatalMessage(
        `${SNAPSHOT_PUBLISH_FAILURE_PREFIX}: ${formatPublishPlanProblem(snapshotPlanned.problem, workspaceRoot)}`,
      ),
    );
    exitProcess(1);
  }
  const snapshotPlan = snapshotPlanned.plan;

  // Detected before the dry-run exit, because the first-publish warning asks
  // the registry through it.
  const detection = await detectPackageManager();
  if ('problem' in detection) {
    logger.error(formatFatalError(detection.problem, workspaceRoot));
    exitProcess(1);
  }
  if (detection.notice !== undefined) logger.info(detection.notice);
  const { adapter } = detection;
  const plan = {
    ...snapshotPlan,
    neverPublished: await findNeverPublishedPackages(snapshotPlan, adapter),
  };

  logger.info(formatPublishPlanSummary(plan));

  const firstPublishWarnings = formatFirstPublishWarnings(plan);
  if (firstPublishWarnings !== undefined) {
    logger.info(firstPublishWarnings);
  }

  if (flags.dryRun === true) {
    logger.info(DRY_RUN_MESSAGE);
    return { branch, plan, cancelled: false };
  }

  if (flags.yes !== true && !(await promptConfirmPublish())) {
    logger.info(PUBLISH_CANCELLED_MESSAGE);
    return { branch, plan, cancelled: true };
  }

  let results: PublishResults;

  try {
    results = await withSnapshotPackageJsons(
      {
        plan,
        snapshotVersion,
        registryUrl,
        tag,
        onInterrupted: ({ exitCode, unrestoredFilePaths }) => {
          if (unrestoredFilePaths.length > 0) {
            logger.error(
              formatFatalMessage(
                formatUnrestoredFiles(unrestoredFilePaths, workspaceRoot),
              ),
            );
          }
          exitProcess(exitCode);
        },
      },
      (abortSignal) =>
        executePublishPlan(plan, adapter, {
          overrideRegistry: true,
          abortSignal,
        }),
    );
  } catch (error) {
    if (!(error instanceof SnapshotRestoreError)) {
      throw error;
    }

    const unrestored = formatUnrestoredFiles(
      error.unrestoredFilePaths,
      workspaceRoot,
    );
    const originalError =
      error.cause === undefined
        ? ''
        : ` Original error: ${toErrorMessage(error.cause)}`;

    // Reported as a failed snapshot publish: no report file follows.
    logger.error(
      formatFatalMessage(
        `${SNAPSHOT_PUBLISH_FAILURE_PREFIX}: ${unrestored}${originalError}`,
      ),
    );
    exitProcess(1);
  }
  logger.info(formatPublishResults(results));

  return { branch, plan, cancelled: false, results };
}

/**
 * The sentence naming the `package.json` files left rewritten for the
 * snapshot, shown relative to `workspaceRoot`.
 */
function formatUnrestoredFiles(
  unrestoredFilePaths: string[],
  workspaceRoot: string,
): string {
  const paths = unrestoredFilePaths
    .map((unrestoredFilePath) => filePath(unrestoredFilePath, workspaceRoot))
    .join(', ');

  return `Could not restore the following package.json file(s), which may now hold snapshot versions and need manual review: ${paths}.`;
}
