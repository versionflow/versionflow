import type { GitTagResult } from '../../shared/types/git-tags.js';
import type { PublishRun } from '../../shared/types/publish.js';
import { PUBLISH_FAILURE_PREFIX } from './publish-failure-prefix.js';
import { PUBLISH_OPTION } from './publish-option.js';
import { DRY_RUN_MESSAGE } from '../../shared/constants/dry-run-message.js';
import { PUBLISH_CANCELLED_MESSAGE } from '../../shared/constants/publish-cancelled-message.js';
import { REQUIRED_WHEN_NOT_INTERACTIVE } from '../../shared/constants/required-when-not-interactive.js';
import {
  RegistryQueryError,
  detectPackageManager,
} from '../../effects/package-manager/index.js';
import {
  executePublishPlan,
  tagPublishRun,
} from '../../workflows/publish-run/index.js';
import {
  canPrompt,
  exitProcess,
  getWorkspaceRoot,
} from '../../effects/process/index.js';
import {
  commandName,
  flowName,
  formatConfigLoadFailure,
  formatFatalError,
  formatFatalMessage,
  formatFirstPublishWarnings,
  formatGitTagResults,
  formatOptionProblems,
  formatProblemGroup,
  formatPublishPlanProblem,
  formatPublishPlanSummary,
  formatPublishResults,
  pkgName,
} from '../../domain/formatting/index.js';
import { loadConfig } from '../../effects/config/index.js';
import { logger } from '../../effects/terminal/index.js';
import { preparePublishPlan } from '../../workflows/prepare-publish-plan/index.js';
import { promptConfirmPublish } from '../../prompts/prompt-confirm-publish.js';
import { readCurrentBranch } from '../../effects/git/index.js';
import { readWorkspacePackages } from '../../effects/workspace/index.js';
import {
  validateBranchForFlows,
  validateFlowPackagesExist,
  validateFlowsList,
} from '../../domain/flows/index.js';

/**
 * Plan and, unless this is a dry run or the user declines, execute a publish,
 * logging as it goes. Throws on any error before an outcome is reached.
 */
export async function runPublish(options: {
  flows?: string[];
  dryRun: boolean;
  yes: boolean;
  interactive: boolean;
}): Promise<PublishRun> {
  const workspaceRoot = getWorkspaceRoot();
  const loaded = await loadConfig(workspaceRoot);
  if (!('config' in loaded)) {
    for (const message of formatConfigLoadFailure(loaded, workspaceRoot))
      logger.error(message);
    exitProcess(1);
  }
  const { config } = loaded;

  // Without a terminal nobody can answer the confirmation, so `--yes` has to.
  // Checked before any git or registry work: nothing is planned or published,
  // and no report file is written.
  if (!options.yes && !options.dryRun && !canPrompt(options.interactive)) {
    logger.error(
      formatOptionProblems([
        `${PUBLISH_OPTION.yes} ${REQUIRED_WHEN_NOT_INTERACTIVE}`,
      ]),
    );
    exitProcess(1);
  }

  const flows = options.flows?.length
    ? options.flows
    : Object.keys(config.releaseFlows);

  if (options.flows?.length) {
    const flowsProblem = validateFlowsList(flows, config);
    if (flowsProblem !== undefined) {
      logger.error(formatFatalError(flowsProblem, workspaceRoot));
      exitProcess(1);
    }
  }

  // Verify that the publish command runs on correct branches for the flows
  const current = await readCurrentBranch({ blockTimeout: false });
  if ('problem' in current) {
    logger.error(formatFatalError(current.problem, workspaceRoot));
    exitProcess(1);
  }
  const branch = current.branch;
  const branchProblem = validateBranchForFlows(
    branch,
    flows,
    config,
    'publish',
  );
  if (branchProblem !== undefined) {
    logger.error(formatFatalError(branchProblem, workspaceRoot));
    exitProcess(1);
  }

  const detection = await detectPackageManager();
  if ('problem' in detection) {
    logger.error(formatFatalError(detection.problem, workspaceRoot));
    exitProcess(1);
  }
  if (detection.notice !== undefined) logger.info(detection.notice);
  const { adapter } = detection;
  // The one workspace read on this path, inside the run, so a failure is
  // reported as a failed publish. Tagging uses this same snapshot, taken
  // before anything was published.
  const packagesState = await readWorkspacePackages(workspaceRoot);
  // A config problem, not a failed publish: reported before any registry
  // query, with no plan summary, no tags and no report file.
  const flowPackagesGroup = validateFlowPackagesExist(
    flows,
    config,
    packagesState,
    workspaceRoot,
  );
  if (flowPackagesGroup !== undefined) {
    logger.error(formatProblemGroup(flowPackagesGroup, workspaceRoot));
    exitProcess(1);
  }
  const planned = await preparePublishPlan(
    config,
    packagesState,
    flows,
    branch,
    adapter,
  ).catch((error: unknown) => {
    if (!(error instanceof RegistryQueryError)) {
      throw error;
    }

    // Reported as a failed publish, like a plan problem.
    logger.error(
      formatFatalMessage(
        `${PUBLISH_FAILURE_PREFIX}: Failed to query published versions for "${pkgName(error.packageName)}": ${error.detail}`,
      ),
    );
    return exitProcess(1);
  });
  if ('problem' in planned) {
    // Reported as a failed publish: no plan summary, no tags and no report
    // file follow.
    logger.error(
      formatFatalMessage(
        `${PUBLISH_FAILURE_PREFIX}: ${formatPublishPlanProblem(planned.problem, workspaceRoot)}`,
      ),
    );
    exitProcess(1);
  }
  const { plan } = planned;

  logger.info(formatPublishPlanSummary(plan));

  const firstPublishWarnings = formatFirstPublishWarnings(plan);
  if (firstPublishWarnings !== undefined) {
    logger.info(firstPublishWarnings);
  }

  if (plan.packagesToPublish.length === 0) {
    if (plan.alreadyPublished.length === 0) {
      const flowNames = flows.map((flow) => `"${flowName(flow)}"`).join(', ');

      logger.info(
        `Nothing to publish — no publishable packages in ${flowNames}. Private packages are never published.`,
      );
    } else {
      logger.info(
        'Nothing to publish — all package versions are already published.',
      );
    }
    // Already-published and private versions may still be missing a tag.
    const gitTags = await tagPublishRun({
      config,
      packagesState,
      flows,
      plan,
      results: undefined,
      dryRun: options.dryRun,
    });
    logGitTagResults(gitTags, options.dryRun);

    return { branch, plan, cancelled: false, gitTags };
  }

  if (options.dryRun) {
    logger.info(DRY_RUN_MESSAGE);

    const gitTags = await tagPublishRun({
      config,
      packagesState,
      flows,
      plan,
      results: undefined,
      dryRun: true,
    });
    logGitTagResults(gitTags, true);

    return { branch, plan, cancelled: false, gitTags };
  }

  if (!options.yes && !(await promptConfirmPublish())) {
    logger.info(PUBLISH_CANCELLED_MESSAGE);
    return { branch, plan, cancelled: true, gitTags: [] };
  }

  const results = await executePublishPlan(plan, adapter);
  logger.info(formatPublishResults(results));

  // Tagging comes after every publish, never interleaved, so a tag failure
  // cannot stop a package from publishing.
  const gitTags = await tagPublishRun({
    config,
    packagesState,
    flows,
    plan,
    results,
    dryRun: false,
  });
  logGitTagResults(gitTags, false);

  return { branch, plan, cancelled: false, results, gitTags };
}

/**
 * Log the git tags of a publish run (stdout), then, if any could not be
 * created, one error line (stderr).
 */
function logGitTagResults(gitTags: GitTagResult[], dryRun: boolean): void {
  const output = formatGitTagResults(gitTags, { dryRun });

  if (output !== '') {
    logger.info(output);
  }

  const failedCount = gitTags.filter((tag) => tag.outcome === 'failed').length;

  if (failedCount > 0) {
    logger.error(
      formatFatalMessage(
        `${String(failedCount)} git tag(s) could not be created. The packages are published; run "${commandName('versionflow publish')}" again to create the missing tags.`,
      ),
    );
  }
}
