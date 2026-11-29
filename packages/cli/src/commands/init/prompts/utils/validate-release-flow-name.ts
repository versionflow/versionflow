/**
 * Whether `value` can name a new release flow: `true`, or the message the
 * prompt shows.
 *
 * @param existingNames The names of the release flows already in the config
 */
export function validateReleaseFlowName(
  value: string,
  existingNames: string[],
): string | true {
  if (existingNames.includes(value)) {
    return 'Release flow with this name already exists';
  }

  // The flow name is a directory name under `.versionflow/`.
  if (!/^[A-Za-z0-9]/.test(value)) {
    return 'Must start with a letter or digit';
  }

  return true;
}
