/** Whether a thrown value is the file system's "no such file or directory" error. */
export function isFileNotFoundError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}
