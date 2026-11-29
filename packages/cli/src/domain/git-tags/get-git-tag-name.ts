/** The git tag name for a package version: `<packageName>@<version>`. */
export function getGitTagName(packageName: string, version: string): string {
  return `${packageName}@${version}`;
}
