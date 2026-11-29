import semver from 'semver';

/**
 * What is wrong with `tag` as an npm dist-tag, or `undefined` when it is
 * usable. A tag must not be empty, must not be a valid SemVer range (`1.x`,
 * `v1`, `v1.2.3`; ranges are checked loosely, as npm does when it parses
 * `pkg@<tag>`), and must survive URI encoding unchanged. Only the first rule
 * a tag breaks is reported.
 */
export function getDistTagProblem(tag: string): string | undefined {
  if (tag === '') {
    return 'Must not be an empty string';
  }

  if (semver.validRange(tag, { loose: true }) !== null) {
    return 'Must not be a valid SemVer range — npm refuses tags like "v1" or "1.x". Use a name such as "v1-lts" or "latest-1"';
  }

  if (encodeURIComponent(tag) !== tag) {
    return 'Must be a valid npm dist-tag: letters, digits and URL-safe characters such as "-", "_" and "." only';
  }

  return undefined;
}
