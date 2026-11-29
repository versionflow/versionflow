export default function getVersionRangeType(
  versionRange: string,
): '^' | '~' | '>=' | '<=' | '>' | '' {
  if (versionRange.startsWith('^')) return '^';
  if (versionRange.startsWith('~')) return '~';
  if (versionRange.startsWith('>=')) return '>=';
  if (versionRange.startsWith('<=')) return '<=';
  if (versionRange.startsWith('>')) return '>';
  return '';
}
