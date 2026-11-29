import type { CommonProblem } from '../common-problem.js';
import type { ReleaseFlow } from '../../schemas/index.js';
import { validateReleaseFlowsDoNotSharePackages } from './validate-release-flows-do-not-share-packages.js';
import { validateSameVersionPackages } from './validate-same-version-packages.js';

export function validateReleaseFlowsContent(
  releaseFlows: Record<string, ReleaseFlow>,
): CommonProblem[] {
  const problems: CommonProblem[] = [];

  // A package can only be included in one release flow
  problems.push(...validateReleaseFlowsDoNotSharePackages(releaseFlows));

  // 'sameVersionPackages' holds only packages from 'include', and a package
  // is in at most one batch
  problems.push(...validateSameVersionPackages(releaseFlows));

  return problems;
}
