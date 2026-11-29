import { COLUMN_GAP } from './column-gap.js';
import { formatFlowGroups } from './format-flow-groups.js';
import type {
  ChangesetReleasePlan,
  ReleasePlan,
} from '../../shared/types/release.js';
import { changesetName } from './changeset-name.js';
import { distTag } from './dist-tag.js';
import { flowName } from './flow-name.js';
import { hint } from './hint.js';
import { pkgName } from './pkg-name.js';
import { sectionHeading } from './section-heading.js';
import { versionBump } from './version-bump.js';

import type { VersionflowConfig } from '@versionflow/config';

export function formatReleasePlanSummary(
  releasePlan: ReleasePlan,
  changesetsReleasePlan: ChangesetReleasePlan,
  config: VersionflowConfig,
): string {
  const groups = Object.entries(changesetsReleasePlan).map(
    ([currentFlowName, flowPlan]) => {
      const releaseType = flowPlan.prereleaseTag
        ? `${hint('(prerelease: ')}${distTag(flowPlan.prereleaseTag)}${hint(')')}`
        : hint('(stable)');

      const packageNames = (
        config.releaseFlows[currentFlowName]?.include ?? []
      ).filter(
        (pkgToRelease) =>
          releasePlan.packagesToRelease[pkgToRelease] !== undefined,
      );

      const removedPaths = flowPlan.changesets
        .map((changeset) => changeset.absoluteFilePath)
        .filter((p) => releasePlan.changesetPathsToRemove.includes(p));

      return {
        flow: `${flowName(currentFlowName)} ${releaseType}`,
        sections: [
          {
            heading: sectionHeading('Packages'),
            rows: packageNames.flatMap((packageName) => {
              const pkg = releasePlan.packagesToRelease[packageName];

              return pkg
                ? [
                    `${pkgName(packageName)}${COLUMN_GAP}` +
                      versionBump(pkg.oldVersion, pkg.newVersion),
                  ]
                : [];
            }),
          },
          {
            heading: sectionHeading('Changesets'),
            rows: flowPlan.changesets.map(
              (changeset) =>
                `${changeset.message}${COLUMN_GAP}` +
                changesetName(changeset.absoluteFilePath) +
                (changeset.excludeFromChangelog
                  ? ` ${hint('(no release)')}`
                  : ''),
            ),
          },
          {
            heading: sectionHeading('Removed changesets'),
            rows: removedPaths.map((p) => changesetName(p)),
          },
        ],
      };
    },
  );

  return formatFlowGroups(groups);
}
