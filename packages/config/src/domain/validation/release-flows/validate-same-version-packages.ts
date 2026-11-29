import type { CommonProblem } from '../common-problem.js';
import type { ReleaseFlow } from '../../schemas/index.js';

export function validateSameVersionPackages(
  releaseFlows: Record<string, ReleaseFlow>,
): CommonProblem[] {
  const problems: CommonProblem[] = [];

  for (const [flowName, flowConfig] of Object.entries(releaseFlows)) {
    if (!flowConfig.sameVersionPackages) {
      continue;
    }

    const includedSet = new Set(flowConfig.include);

    const packageOccurrences = new Map<string, number>();

    for (
      let batchIdx = 0;
      batchIdx < flowConfig.sameVersionPackages.length;
      batchIdx++
    ) {
      flowConfig.sameVersionPackages[batchIdx]?.forEach(
        (packageName, packageIdx) => {
          packageOccurrences.set(
            packageName,
            (packageOccurrences.get(packageName) ?? 0) + 1,
          );

          // Packages from 'sameVersionPackages' must be present in 'include'
          if (!includedSet.has(packageName)) {
            problems.push({
              message: `Package "${packageName}" must be included in the release flow`,
              location: {
                kind: 'json',
                value: `releaseFlows.${flowName}.sameVersionPackages.${String(batchIdx)}.${String(packageIdx)}`,
              },
            });
          }
        },
      );
    }

    for (const [packageName, totalOccurrences] of packageOccurrences) {
      // Different batches should not have the same packages
      if (totalOccurrences > 1) {
        problems.push({
          message: `Package "${packageName}" must not occur in multiple batches`,
          location: {
            kind: 'json',
            value: `releaseFlows.${flowName}.sameVersionPackages`,
          },
        });
      }
    }
  }

  return problems;
}
