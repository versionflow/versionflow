import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

function readBody(pathFromRepoRoot: string, nextHeading: string): string {
  const text = readFileSync(
    fileURLToPath(new URL(`../../${pathFromRepoRoot}`, import.meta.url)),
    'utf8',
  );
  const start = text.indexOf('\n') + 1;
  const end = text.indexOf(`\n## ${nextHeading}\n`);

  return text.slice(start, end === -1 ? undefined : end);
}

describe('@versionflow/cli README', () => {
  it('has the same introduction, install steps and example as the repository README', () => {
    // npm shows the package's README, GitHub shows the repository's. They
    // differ only in the title and in what follows the documentation link.
    expect(readBody('packages/cli/README.md', 'License')).toBe(
      readBody('README.md', 'Contributing'),
    );
  });
});
