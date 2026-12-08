/** Writes `text` and a newline to stdout. */
export function writeLine(text: string): void {
  process.stdout.write(`${text}\n`);
}
