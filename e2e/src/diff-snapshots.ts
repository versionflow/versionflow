export type SnapshotDiff = {
  /** Files added or changed, with their new content, sorted by path. */
  written: Record<string, string>;
  /** Paths of the files that are gone, sorted. */
  removed: string[];
};

/** Compares two `repo.snapshot()` trees taken before and after a run. */
export function diffSnapshots(
  before: Record<string, string>,
  after: Record<string, string>,
): SnapshotDiff {
  const written = Object.fromEntries(
    Object.entries(after)
      .filter(([file, content]) => before[file] !== content)
      .sort(([left], [right]) => (left < right ? -1 : 1)),
  );
  const removed = Object.keys(before)
    .filter((file) => !(file in after))
    .sort();

  return { written, removed };
}
