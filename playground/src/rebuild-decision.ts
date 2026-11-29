export type RebuildInputs = {
  /** Is there already a `.playground/` on disk? */
  playgroundExists: boolean;
  /** `--yes` was passed. */
  assumeYes: boolean;
  /** Is there a terminal to ask on? */
  interactive: boolean;
};

export type RebuildDecision =
  /** Nothing to lose, or the user already said yes on the command line. */
  | { kind: 'proceed' }
  /** There is something to lose and someone to ask. */
  | { kind: 'ask' }
  /** There is something to lose and no way to ask. */
  | { kind: 'refuse'; reason: string };

/**
 * Whether rebuilding `.playground/` needs the user's say-so first.
 *
 * Every run rewrites the fixture's own files — package.json versions,
 * `.versionflow/config.json`, and the changesets the spec ships — so a rebuild
 * discards whatever `init`, `changeset`, and `version` produced in the last
 * one. `--keep` does not change that; it only spares files the spec doesn't
 * own. So the question is asked whenever a playground is already there,
 * regardless of `--keep`.
 */
export function rebuildDecision({
  playgroundExists,
  assumeYes,
  interactive,
}: RebuildInputs): RebuildDecision {
  if (!playgroundExists || assumeYes) {
    return { kind: 'proceed' };
  }

  if (!interactive) {
    return {
      kind: 'refuse',
      reason:
        '.playground/ already exists and there is no terminal to confirm on. Re-run with --yes to replace it.',
    };
  }

  return { kind: 'ask' };
}
