/** Writes `text` to stdout exactly as given; adds no newline. */
export function writeStdout(text: string): void {
  process.stdout.write(text);
}
