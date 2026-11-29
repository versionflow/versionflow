import type { PublishedPackageInfo } from '../../shared/types/publish.js';

/**
 * Parse the stdout of `<pm> view <pkg> versions dist-tags --json`. Asking for
 * two fields makes both npm and pnpm answer with an object keyed by field —
 * `{ "versions": [...], "dist-tags": {...} }` — even for a single version; a
 * bare string for `versions` is still accepted in case a registry or package
 * manager unwraps a one-element list.
 */
export function parsePublishedPackageInfo(
  stdout: string,
): PublishedPackageInfo {
  const trimmed = stdout.trim();
  if (!trimmed) {
    return { versions: [], distTags: {} };
  }

  const parsed: unknown = JSON.parse(trimmed);

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { versions: [], distTags: {} };
  }

  const record = parsed as Record<string, unknown>;

  return {
    versions: parseVersions(record['versions']),
    distTags: parseDistTags(record['dist-tags']),
  };
}

function parseVersions(value: unknown): string[] {
  if (typeof value === 'string') {
    return [value];
  }

  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string');
  }

  return [];
}

function parseDistTags(value: unknown): Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
}
