/** Writes `text` to stderr exactly as given; adds no newline. */
export function writeStderr(text: string): void {
  process.stderr.write(text);
}
