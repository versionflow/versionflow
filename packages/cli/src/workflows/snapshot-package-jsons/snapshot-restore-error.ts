/**
 * What `withSnapshotPackageJsons` rejects with when `package.json` files were
 * left rewritten for the snapshot: their absolute paths, and as `cause` what
 * the wrapped run rejected with, if it did.
 */
export class SnapshotRestoreError extends Error {
  readonly unrestoredFilePaths: string[];

  constructor(unrestoredFilePaths: string[], cause: unknown) {
    super(
      `Could not restore ${String(unrestoredFilePaths.length)} package.json file(s)`,
      { cause },
    );
    this.name = 'SnapshotRestoreError';
    this.unrestoredFilePaths = unrestoredFilePaths;
  }
}
