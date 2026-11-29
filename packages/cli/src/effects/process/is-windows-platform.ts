/** Whether the CLI is running on Windows. */
export function isWindowsPlatform(): boolean {
  return process.platform === 'win32';
}
