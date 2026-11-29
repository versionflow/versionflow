export function createSnapshotVersion(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  const timestamp =
    String(now.getUTCFullYear()) +
    pad(now.getUTCMonth() + 1) +
    pad(now.getUTCDate()) +
    pad(now.getUTCHours()) +
    pad(now.getUTCMinutes()) +
    pad(now.getUTCSeconds());
  return `0.0.0-${timestamp}`;
}
