/**
 * Sends `signal` to the process `pid`. A process that has already exited, or
 * one this process may not signal, is left alone. Never throws, and does not
 * say whether the signal was delivered.
 */
export function signalProcess(pid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(pid, signal);
  } catch {
    // ESRCH (already gone) or EPERM (not ours to signal).
  }
}
