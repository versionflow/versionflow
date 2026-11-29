import { newVersion } from './new-version.js';
import { pkgVersion } from './pkg-version.js';

export function versionBump(
  oldVersion: string,
  updatedVersion: string,
): string {
  return `${pkgVersion(oldVersion)} → ${newVersion(updatedVersion)}`;
}
