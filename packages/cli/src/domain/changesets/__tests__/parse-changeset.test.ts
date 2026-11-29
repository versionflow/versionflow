import { describe, expect, test } from 'vitest';

import type { CommonProblem } from '@versionflow/config';
import { parseChangeset } from '../parse-changeset.js';

const VALID_CHANGESET_CONTENT = `---
bumpType: minor
packages:
  - pkg-a
  - pkg-b
---

Add new feature
`;

const VALID_CHANGESET_WITH_CATEGORY = `---
bumpType: patch
changelogCategoryLabel: Bug Fixes
packages:
  - pkg-a
---

Fix a bug
`;

function parseValid(
  content: string,
): Exclude<ReturnType<typeof parseChangeset>, { problem: CommonProblem }> {
  const result = parseChangeset(content, '/some/dir/changeset.md');

  if ('problem' in result) {
    throw new Error(`Expected a changeset, got: ${result.problem.message}`);
  }

  return result;
}

describe('parseChangeset', () => {
  test('returns parsed frontMatter from YAML front matter', () => {
    const result = parseValid(VALID_CHANGESET_CONTENT);

    expect(result.frontMatter).toEqual({
      bumpType: 'minor',
      packages: ['pkg-a', 'pkg-b'],
    });
  });

  test('returns the provided fileAbsolutePath', () => {
    const result = parseValid(VALID_CHANGESET_CONTENT);

    expect(result.fileAbsolutePath).toBe('/some/dir/changeset.md');
  });

  test('parses changelogCategoryLabel from front matter', () => {
    const result = parseValid(VALID_CHANGESET_WITH_CATEGORY);

    expect(result.frontMatter).toEqual({
      bumpType: 'patch',
      changelogCategoryLabel: 'Bug Fixes',
      packages: ['pkg-a'],
    });
  });

  test('trims leading/trailing whitespace from the message', () => {
    const content = `---\nbumpType: minor\npackages:\n  - pkg-a\n---\n\n\n  Trimmed message  \n\n`;

    const result = parseValid(content);

    expect(result.message).toBe('Trimmed message');
  });

  test('returns a problem when file has no front matter delimiters', () => {
    const result = parseChangeset(
      'No front matter here',
      '/some/dir/changeset.md',
    );

    expect(result).toStrictEqual({
      problem: {
        message:
          'Invalid changeset file format. Expected a markdown file with a YAML front matter',
      },
    });
  });

  test('returns a problem when file has only an opening delimiter', () => {
    const result = parseChangeset(
      '---\nbumpType: minor\n',
      '/some/dir/changeset.md',
    );

    expect(result).toStrictEqual({
      problem: {
        message:
          'Invalid changeset file format. Expected a markdown file with a YAML front matter',
      },
    });
  });

  test('returns a problem when YAML front matter is invalid', () => {
    const invalidYaml = `---\n: invalid: yaml: content\n---\n\nSome message\n`;

    const result = parseChangeset(invalidYaml, '/some/dir/changeset.md');

    expect(Object.keys(result)).toStrictEqual(['problem']);
    const { problem } = result as { problem: CommonProblem };
    expect(Object.keys(problem)).toStrictEqual(['message']);
    expect(problem.message).toMatch(
      /^Failed to parse changeset front matter: incomplete explicit mapping pair; a key node is missed; or followed by a non-tabulated empty line \(2:1\)/,
    );
  });
});
