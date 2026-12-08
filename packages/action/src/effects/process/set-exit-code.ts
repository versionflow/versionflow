/** Sets the exit code the process ends with, without ending it. */
export function setExitCode(code: number): void {
  process.exitCode = code;
}
