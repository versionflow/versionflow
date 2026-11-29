import type { CommonProblem } from '../common-problem.js';
import type { ReleaseFlow } from '../../schemas/index.js';

export function validateReleaseFlowsDoNotSharePackages(
  releaseFlows: Record<string, ReleaseFlow>,
): CommonProblem[] {
  const problems: CommonProblem[] = [];

  const releaseFlowsPerPackage = new Map<string, string[]>();

  for (const [flowName, flowConfig] of Object.entries(releaseFlows)) {
    for (const packageName of flowConfig.include) {
      const flowsList = releaseFlowsPerPackage.get(packageName) ?? [];
      flowsList.push(flowName);
      releaseFlowsPerPackage.set(packageName, flowsList);
    }
  }

  for (const [packageName, flowsList] of releaseFlowsPerPackage) {
    if (flowsList.length < 2) {
      continue;
    }

    problems.push({
      location: { kind: 'json', value: 'releaseFlows' },
      message: `Package "${packageName}" must not be included in multiple release flows: "${flowsList.join('", "')}"`,
    });
  }
  return problems;
}
