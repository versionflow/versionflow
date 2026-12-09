import type { StalenessInput } from './staleness-input.js';

/**
 * One sentence for each changeset, package version and flow state file that
 * differs between the cut and the tip of the base branch. Empty when the
 * release is current.
 */
export function findStaleReasons(input: StalenessInput): string[] {
  return [
    ...input.changesets
      .filter(({ atCut, atTip }) => atTip !== atCut)
      .map(({ path, atTip }) =>
        atTip === undefined
          ? `The changeset ${path} was removed from the base branch after the cut.`
          : `The changeset ${path} changed on the base branch after the cut.`,
      ),
    ...input.versions
      .filter(({ atCut, atTip }) => atTip !== atCut)
      .map(
        ({ path, atCut, atTip }) =>
          `The version in ${path} changed on the base branch after the cut (${atCut} to ${atTip ?? 'none'}).`,
      ),
    ...input.flowStates
      .filter(({ atCut, atTip }) => atTip !== atCut)
      .map(
        ({ path }) =>
          `The flow state file ${path} changed on the base branch after the cut.`,
      ),
  ];
}
