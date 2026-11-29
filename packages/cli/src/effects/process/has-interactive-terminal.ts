/**
 * Whether both stdin and stdout are terminals: without one on stdin nobody can
 * answer, without one on stdout nobody sees the question.
 */
export function hasInteractiveTerminal(): boolean {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    return false;
  }

  return true;
}
