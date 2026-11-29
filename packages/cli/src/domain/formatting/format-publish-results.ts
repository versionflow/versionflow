import { COLUMN_GAP } from './column-gap.js';
import { formatFlowGroups } from './format-flow-groups.js';
import { distTag } from './dist-tag.js';
import { errorMessage } from './error-message.js';
import { flowName } from './flow-name.js';
import { glyph } from './glyph.js';
import { hint } from './hint.js';
import { pkgName } from './pkg-name.js';
import { pkgVersion } from './pkg-version.js';

import type { PublishResults } from '../../shared/types/publish.js';

export function formatPublishResults(results: PublishResults): string {
  const flows = new Set<string>([
    ...results.published.map((p) => p.flow),
    ...results.failed.map((p) => p.flow),
    ...results.skipped.map((p) => p.flow),
  ]);

  const groups = [...flows].map((flow) => ({
    flow: flowName(flow),
    sections: [
      {
        rows: [
          ...results.published
            .filter((p) => p.flow === flow)
            .map(
              (p) =>
                `${glyph.success} ${pkgName(p.name)}${COLUMN_GAP}` +
                `${pkgVersion(p.version)}${COLUMN_GAP}(${distTag(p.tag)})`,
            ),
          ...results.failed
            .filter((p) => p.flow === flow)
            .map(
              (p) =>
                `${glyph.failure} ${pkgName(p.name)}${COLUMN_GAP}` +
                `${pkgVersion(p.version)}${COLUMN_GAP}${errorMessage(p.error)}`,
            ),
          ...results.skipped
            .filter((p) => p.flow === flow)
            .map(
              (p) =>
                `${glyph.skipped} ${pkgName(p.name)}${COLUMN_GAP}` +
                `${pkgVersion(p.version)}${COLUMN_GAP}${hint('(skipped)')}`,
            ),
        ],
      },
    ],
  }));

  return formatFlowGroups(groups);
}
