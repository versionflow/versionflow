/** Ends the process with the given exit code. */
export function exitProcess(code: number): never {
  process.exit(code);
}
