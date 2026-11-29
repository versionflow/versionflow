import { execFile } from 'node:child_process';

/**
 * Windows only. Force-kills `pid` and every process below it with
 * `taskkill /T /F`. Resolves once `taskkill` has finished, whatever its
 * outcome; never rejects.
 *
 * Not verified by any test: no test runs on Windows.
 */
export function killProcessTreeOnWindows(pid: number): Promise<void> {
  return new Promise((resolve) => {
    execFile('taskkill', ['/pid', String(pid), '/T', '/F'], () => {
      resolve();
    });
  });
}
