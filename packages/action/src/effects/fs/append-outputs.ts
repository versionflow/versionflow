import { randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';

/**
 * Appends each output to the file at `path` in GitHub's multi-line format
 * (`name<<delimiter`, the value, `delimiter`), with a random delimiter.
 */
export function appendOutputs(
  path: string,
  outputs: Record<string, string>,
): void {
  const blocks = Object.entries(outputs).map(([name, value]) => {
    const delimiter = `ghadelimiter_${randomUUID()}`;
    return `${name}<<${delimiter}\n${value}\n${delimiter}\n`;
  });
  appendFileSync(path, blocks.join(''));
}
