/** Height of the terminal in rows; undefined when stdout is not a terminal. */
export function getTerminalRows(): number | undefined {
  return process.stdout.rows;
}
