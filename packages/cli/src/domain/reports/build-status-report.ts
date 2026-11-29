import type {
  ChangesetReleasePlan,
  PackageBumps,
  ReleasePlan,
} from '../../shared/types/release.js';
import type {
  StatusReport,
  StatusReportFlow,
  StatusReportPackage,
} from './status-report.js';

import type { VersionflowConfig } from '@versionflow/config';
import { buildReportChangeset } from './build-report-changeset.js';
import { compareCodePoints } from '../ordering/index.js';
import { toReportFilePath } from './to-report-file-path.js';

/**
 * Map a release plan to the `status --json` document. Pure: everything it
 * reports comes from its arguments.
 *
 * @param input.flows The selected flows, in the order they are reported
 * @param input.workspaceRoot Changeset paths are reported relative to it
 */
export function buildStatusReport(input: {
  branch: string;
  flows: string[];
  config: VersionflowConfig;
  releasePlan: ReleasePlan;
  changesetsReleasePlan: ChangesetReleasePlan;
  packageBumps: PackageBumps;
  workspaceRoot: string;
}): StatusReport {
  const { config, releasePlan, changesetsReleasePlan, packageBumps } = input;

  const flows = input.flows.map((flowName): StatusReportFlow => {
    const flowConfig = config.releaseFlows[flowName];
    const flowPlan = changesetsReleasePlan[flowName];

    if (!flowConfig || !flowPlan) {
      throw new Error(
        `No config or release plan found for flow "${flowName}" while building the status report. This is likely a bug in VersionFlow. Please report it to the maintainers.`,
      );
    }

    const changesets = flowPlan.changesets
      .map((changeset) => ({
        changeset,
        file: toReportFilePath(input.workspaceRoot, changeset.absoluteFilePath),
      }))
      .sort((left, right) => compareCodePoints(left.file, right.file));

    const pendingChangesets = changesets.map(({ changeset, file }) =>
      buildReportChangeset(changeset, file),
    );

    const packagesToRelease = flowConfig.include.flatMap(
      (packageName): StatusReportPackage[] => {
        const packageRelease = releasePlan.packagesToRelease[packageName];
        const packageBump = packageBumps[packageName];

        if (!packageRelease || !packageBump) {
          return [];
        }

        return [
          {
            name: packageName,
            currentVersion: packageRelease.oldVersion,
            newVersion: packageRelease.newVersion,
            bumpType: packageBump.bumpType,
            reasons: packageBump.reasons,
            changesetFiles: changesets
              .filter(
                ({ changeset }) =>
                  changeset.excludeFromChangelog !== true &&
                  changeset.packages.includes(packageName),
              )
              .map(({ file }) => file),
          },
        ];
      },
    );

    const hasStage = flowPlan.releaseStage !== 'stable';

    return {
      name: flowName,
      type: flowConfig.type,
      stage: hasStage ? flowPlan.releaseStage : null,
      prereleaseTag: hasStage ? (flowPlan.prereleaseTag ?? null) : null,
      pendingChangesets,
      packagesToRelease,
    };
  });

  return {
    hasReleases: Object.keys(releasePlan.packagesToRelease).length > 0,
    branch: input.branch,
    flows,
  };
}
