/** A registry URL in the form npm prints it: with exactly one trailing slash. */
export function normalizeRegistryUrl(url: string): string {
  return `${url.replace(/\/+$/, '')}/`;
}
