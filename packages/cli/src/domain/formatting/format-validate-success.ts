import { glyph } from './glyph.js';

/**
 * The one line `validate` prints when everything checked out.
 */
export function formatValidateSuccess(
  changesetCount: number,
  flowCount: number,
): string {
  const changesets = `${String(changesetCount)} ${changesetCount === 1 ? 'changeset' : 'changesets'}`;
  const flows = `${String(flowCount)} ${flowCount === 1 ? 'flow' : 'flows'}`;

  return `${glyph.success} Config and ${changesets} in ${flows} are valid.`;
}
