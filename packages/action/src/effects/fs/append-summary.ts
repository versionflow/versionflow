import { appendFileSync } from 'node:fs';

/** Appends `markdown` and a newline to the job summary file at `path`. */
export function appendSummary(path: string, markdown: string): void {
  appendFileSync(path, `${markdown}\n`);
}
