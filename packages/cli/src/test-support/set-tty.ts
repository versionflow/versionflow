/** Sets `isTTY` on the process's stdin and stdout. */
export function setTty(
  stdin: boolean | undefined,
  stdout: boolean | undefined,
): void {
  Object.defineProperty(process.stdin, 'isTTY', {
    value: stdin,
    configurable: true,
  });
  Object.defineProperty(process.stdout, 'isTTY', {
    value: stdout,
    configurable: true,
  });
}
