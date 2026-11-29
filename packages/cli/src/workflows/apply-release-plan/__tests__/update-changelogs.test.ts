import { beforeEach, describe, expect, test } from 'vitest';
import { readFile, writeFile } from 'node:fs/promises';

import type { ReleasePlan } from '../../../shared/types/release.js';
import path from 'node:path';
import { updateChangelogs } from '../update-changelogs.js';
import { createTempDir } from '../../../test-support/create-temp-dir.js';

const ENTRY = '## 1.1.0\n\n### Feature\n\n- Add a feature';

describe('updateChangelogs', () => {
  let dir: string;
  let changelogPath: string;

  beforeEach(async () => {
    dir = await createTempDir();
    changelogPath = path.join(dir, 'CHANGELOG.md');
  });

  function releasePlan(): ReleasePlan {
    return {
      packagesToRelease: {
        'pkg-a': {
          oldVersion: '1.0.0',
          newVersion: '1.1.0',
          pkgJsonAbsolutePath: path.join(dir, 'package.json'),
          changelogAbsolutePath: changelogPath,
          releaseMessagesPerCategory: { Feature: ['Add a feature'] },
        },
      },
      versionSpecifiersToUpdate: {},
      changesetPathsToRemove: [],
      updatedFlowStates: {},
    };
  }

  async function update(original: string | undefined): Promise<{
    content: string;
    originalFiles: Record<string, string | undefined>;
  }> {
    if (original !== undefined) {
      await writeFile(changelogPath, original);
    }
    const originalFiles: Record<string, string | undefined> = {};

    await updateChangelogs(releasePlan(), originalFiles);

    return { content: await readFile(changelogPath, 'utf-8'), originalFiles };
  }

  test('creates a new changelog titled with the package name', async () => {
    const { content, originalFiles } = await update(undefined);

    expect(content).toBe(`# pkg-a\n\n${ENTRY}\n`);
    expect(originalFiles).toEqual({ [changelogPath]: undefined });
  });

  test.each([
    ['no', '# Changelog'],
    ['one', '# Changelog\n'],
    ['several', '# Changelog\n\n\n'],
  ])(
    'appends the entry to a one-line changelog with %s trailing newline(s)',
    async (_, original) => {
      const { content, originalFiles } = await update(original);

      expect(content).toBe(`# Changelog\n\n${ENTRY}\n`);
      expect(originalFiles).toEqual({ [changelogPath]: original });
    },
  );

  const existing = '# Changelog\n\n## 1.0.0\n\n### Fixes\n\n- Fix a bug';

  test.each([
    ['no', existing],
    ['one', `${existing}\n`],
    ['several', `${existing}\n\n\n`],
  ])(
    'inserts the entry after the title of a multi-line changelog with %s trailing newline(s), ending it with one newline',
    async (_, original) => {
      const { content, originalFiles } = await update(original);

      expect(content).toBe(
        `# Changelog\n\n${ENTRY}\n\n## 1.0.0\n\n### Fixes\n\n- Fix a bug\n`,
      );
      expect(originalFiles).toEqual({ [changelogPath]: original });
    },
  );

  test('keeps the CRLF line endings of an existing changelog, writes the entry with LF and ends the file with one LF', async () => {
    const original =
      '# Changelog\r\n\r\n## 1.0.0\r\n\r\n### Fixes\r\n\r\n- Fix a bug\r\n';

    const { content, originalFiles } = await update(original);

    expect(content).toBe(
      `# Changelog\r\n\n${ENTRY}\n\r\n## 1.0.0\r\n\r\n### Fixes\r\n\r\n- Fix a bug\n`,
    );
    expect(originalFiles).toEqual({ [changelogPath]: original });
  });
});
