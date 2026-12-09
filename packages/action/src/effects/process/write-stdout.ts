/** Writes `text` to stdout as it is. */
export function writeStdout(text: string): void {
  process.stdout.write(text);
}
