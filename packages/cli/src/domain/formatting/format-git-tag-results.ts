import { COLUMN_GAP } from './column-gap.js';
import { indent } from './indent.js';
import { commitSha } from './commit-sha.js';
import { errorMessage } from './error-message.js';
import { gitTagName } from './git-tag-name.js';
import { glyph } from './glyph.js';
import { heading } from './heading.js';
import { hint } from './hint.js';

import type { GitTagResult } from '../../shared/types/git-tags.js';

/**
 * The local git tags of a publish run. Empty when there are none to report,
 * for example when every flow has `gitTags: false`.
 */
export function formatGitTagResults(
  tags: GitTagResult[],
  options: { dryRun: boolean },
): string {
  if (tags.length === 0) {
    return '';
  }

  const title = options.dryRun
    ? `${heading('Git tags')} ${hint('(dry run, none created)')}`
    : heading('Git tags');

  return [title, ...tags.map((tag) => indent(1, formatRow(tag)))].join('\n');
}

function formatRow(tag: GitTagResult): string {
  const name = gitTagName(tag.name);

  switch (tag.outcome) {
    case 'created':
      return `${glyph.success} ${name}${COLUMN_GAP}${hint('created')}`;
    case 'pending':
      return `${glyph.pending} ${name}${COLUMN_GAP}${hint('would be created')}`;
    case 'alreadyExists':
      return `${glyph.skipped} ${name}${COLUMN_GAP}${hint('already exists')}`;
    case 'conflict':
      return (
        `${glyph.warning} ${name}${COLUMN_GAP}` +
        `exists on ${commitSha(tag.existingCommit)}, not on ${commitSha(tag.commit)}. Left untouched.`
      );
    case 'failed':
      return `${glyph.failure} ${name}${COLUMN_GAP}${errorMessage(tag.error)}`;
  }
}
