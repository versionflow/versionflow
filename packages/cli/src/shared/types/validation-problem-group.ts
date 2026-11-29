import type { CommonProblem } from '@versionflow/config';

/** What was being done when the problems of a group were found. */
type ValidationActivity =
  | 'resolving config'
  | 'resolving release flow state'
  | 'generating the default config'
  | 'checking release flow packages'
  | 'checking linked package versions'
  | 'validating changeset';

/**
 * Problems found in one file, with the phrase `formatProblemGroup` puts in its
 * header (e.g. `validating changeset`).
 */
export type ValidationProblemGroup = {
  fileAbsolutePath: string;
  activity: ValidationActivity;
  problems: CommonProblem[];
};
