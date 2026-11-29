/**
 * What `executeReleasePlan` rejects with when its rollback left files as the
 * release wrote them: their absolute paths, and as `cause` the error that
 * started the rollback.
 */
export class ReleaseRollbackError extends Error {
  readonly unrestoredFilePaths: string[];

  constructor(unrestoredFilePaths: string[], cause: unknown) {
    super(
      `Rollback could not restore ${String(unrestoredFilePaths.length)} file(s)`,
      { cause },
    );
    this.name = 'ReleaseRollbackError';
    this.unrestoredFilePaths = unrestoredFilePaths;
  }
}
