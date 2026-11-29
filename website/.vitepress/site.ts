export const SITE_ORIGIN =
  process.env['VERSIONFLOW_DOCS_ORIGIN'] ?? 'https://versionflow.github.io';
export const SITE_BASE = '/versionflow/';
export const SITE_URL = SITE_ORIGIN + SITE_BASE;
export const REPO_URL = 'https://github.com/versionflow/versionflow';
/** Where the built site serves the config JSON Schema, relative to the base. */
export const CONFIG_SCHEMA_PATH = 'schema/config.json';

/** The absolute URL for a site path such as `/reference/config`. */
export function pageUrl(path: string): string {
  return SITE_URL + path.replace(/^\//, '');
}
