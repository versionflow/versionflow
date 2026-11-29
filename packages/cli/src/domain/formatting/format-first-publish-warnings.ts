import { distTag } from './dist-tag.js';
import { glyph } from './glyph.js';
import { pkgName } from './pkg-name.js';
import { newVersion } from './new-version.js';

import { LATEST_DIST_TAG } from '../../shared/constants/latest-dist-tag.js';
import type { PublishPlan } from '../../shared/types/publish.js';

/**
 * A warning for each package that has never been published and goes out under
 * a tag other than `latest`: on a first publish the registry points `latest`
 * at the new version too. Returns `undefined` when there is nothing to warn
 * about.
 */
export function formatFirstPublishWarnings(
  plan: PublishPlan,
): string | undefined {
  const neverPublished = new Set(plan.neverPublished ?? []);

  const lines = plan.packagesToPublish
    .filter((p) => neverPublished.has(p.name) && p.tag !== LATEST_DIST_TAG)
    .map(
      (p) =>
        `${glyph.warning} ${pkgName(p.name)} has never been published, so publishing it under ` +
        `${distTag(p.tag)} also points ${distTag(LATEST_DIST_TAG)} at ${newVersion(p.version)}.`,
    );

  return lines.length > 0 ? lines.join('\n') + '\n' : undefined;
}
