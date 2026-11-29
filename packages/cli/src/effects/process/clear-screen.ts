/**
 * Move the cursor home and clear the screen below it, exactly as
 * `console.clear()` does; nothing unless stdout is a terminal.
 */
export function clearScreen(): void {
  if (process.stdout.isTTY && process.env['TERM'] !== 'dumb') {
    process.stdout.write('\x1b[1;1H');
    process.stdout.write('\x1b[0J');
  }
}
