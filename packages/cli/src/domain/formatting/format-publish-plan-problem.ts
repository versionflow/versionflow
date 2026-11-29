import { getConfigAbsolutePath } from '@versionflow/config';

import { LATEST_DIST_TAG } from '../../shared/constants/latest-dist-tag.js';
import type {
  LatestTagRegression,
  PublishPlanProblem,
} from '../../shared/types/publish.js';
import { distTag } from './dist-tag.js';
import { filePath } from './file-path.js';
import { flowName } from './flow-name.js';
import { jsonPath } from './json-path.js';
import { newVersion } from './new-version.js';
import { pkgName } from './pkg-name.js';
import { pkgVersion } from './pkg-version.js';

/** The Backporting guide on the docs site, linked from the `latest` guard. */
const BACKPORTING_GUIDE_URL =
  'https://versionflow.github.io/versionflow/guides/backporting';

/**
 * The message for a publish plan that could not be built. A `latest`
 * regression names every offending package with its version, its flow and
 * the registry's `latest`; the config path in its hint is shown relative to
 * `workspaceRoot`.
 */
export function formatPublishPlanProblem(
  problem: PublishPlanProblem,
  workspaceRoot: string,
): string {
  return problem.kind === 'dependency-cycle'
    ? `Circular dependency detected involving package "${pkgName(problem.packageName)}" while ordering packages for publishing.`
    : formatLatestTagRegressions(problem.regressions, workspaceRoot);
}

function formatLatestTagRegressions(
  regressions: LatestTagRegression[],
  workspaceRoot: string,
): string {
  const latest = `"${distTag(LATEST_DIST_TAG)}"`;
  const rows = regressions.map(
    (regression) =>
      `  ${pkgName(regression.name)} ${newVersion(regression.version)} (flow "${flowName(regression.flow)}") — ${latest} is ${pkgVersion(regression.registryLatest)}`,
  );
  const configPath = filePath(
    getConfigAbsolutePath(workspaceRoot),
    workspaceRoot,
  );

  return [
    `Refusing to move the ${latest} dist-tag to a lower version. Nothing was published.`,
    ...rows,
    `Releasing an older line from a maintenance branch? Set "${jsonPath('distTag')}" on the stable flow in that branch's ${configPath} (e.g. "${distTag('v1-lts')}"). See ${BACKPORTING_GUIDE_URL}`,
  ].join('\n');
}
