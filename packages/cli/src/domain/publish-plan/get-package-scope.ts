/** The npm scope of a package name, or undefined when it is unscoped. */
export function getPackageScope(packageName: string): string | undefined {
  if (!packageName.startsWith('@')) {
    return undefined;
  }

  const separatorIndex = packageName.indexOf('/');

  return separatorIndex === -1
    ? undefined
    : packageName.slice(0, separatorIndex);
}
