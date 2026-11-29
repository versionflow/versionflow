import { distTag } from './dist-tag.js';
import { flowName } from './flow-name.js';
import { newVersion } from './new-version.js';
import { pkgName } from './pkg-name.js';
import { pkgVersion } from './pkg-version.js';
import { registryUrl } from './registry-url.js';
import { sectionHeading } from './section-heading.js';

import { COLUMN_GAP } from './column-gap.js';
import type { PublishPlan } from '../../shared/types/publish.js';
import { formatFlowGroups } from './format-flow-groups.js';

export function formatPublishPlanSummary(plan: PublishPlan): string {
  const flows = new Set<string>([
    ...plan.packagesToPublish.map((p) => p.flow),
    ...plan.alreadyPublished.map((p) => p.flow),
  ]);

  const registryUrls = new Set(
    plan.packagesToPublish.map((p) => p.registryUrl),
  );

  // One shared registry is a property of the run, so it is stated once up top.
  // Mixed registries belong on the rows, where they say which is which.
  const sharedRegistryUrl =
    registryUrls.size === 1 ? [...registryUrls][0] : undefined;
  const registryColumn = (url: string) =>
    sharedRegistryUrl === undefined ? `${COLUMN_GAP}${registryUrl(url)}` : '';

  const groups = [...flows].map((flow) => ({
    flow: flowName(flow),
    sections: [
      {
        heading: sectionHeading('To publish'),
        rows: plan.packagesToPublish
          .filter((p) => p.flow === flow)
          .map(
            (p) =>
              `${pkgName(p.name)}${COLUMN_GAP}${newVersion(p.version)}` +
              `${COLUMN_GAP}(${distTag(p.tag)})${registryColumn(p.registryUrl)}`,
          ),
      },
      {
        heading: sectionHeading('Already published'),
        rows: plan.alreadyPublished
          .filter((p) => p.flow === flow)
          .map(
            (p) => `${pkgName(p.name)}${COLUMN_GAP}${pkgVersion(p.version)}`,
          ),
      },
    ],
  }));

  const flowGroups = formatFlowGroups(groups);

  return sharedRegistryUrl === undefined
    ? flowGroups
    : `${sectionHeading('Registry:')} ${registryUrl(sharedRegistryUrl)}\n\n${flowGroups}`;
}
