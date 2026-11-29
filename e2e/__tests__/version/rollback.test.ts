import { describe, expect, it } from 'vitest';

import { createRepo } from '@versionflow/test-fixtures/repo';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

describe('version — rollback on failure', () => {
  it('restores every file and fails loudly when a write fails', async () => {
    // `app` has a pre-existing CHANGELOG.md with a trailing newline, and is
    // ordered before `lib` in the single changeset's `packages` list — which
    // is also the order `updateChangelogs` writes packages in. That makes
    // `app`'s changelog write a *real*, successful write to disk before the
    // forced failure on `lib` happens, so rollback must restore `app`'s file
    // byte-for-byte (including the trailing newline) rather than merely
    // recreate its content.
    const repo = await createRepo({
      packages: {
        app: {
          version: '1.0.0',
          changelog: '# app\n\n## 1.0.0\n\n### Feature\n\n- old change\n',
        },
        lib: { version: '1.0.0' },
      },
      flows: {
        stable: {
          type: 'stable',
          include: ['app', 'lib'],
          releaseBranch: 'main',
        },
      },
      changesets: {
        stable: [
          {
            bumpType: 'minor',
            packages: ['app', 'lib'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'main',
    });

    // A directory where `lib`'s changelog belongs. Changelogs are written
    // after package.json files and flow states, and `app`'s changelog (which
    // already exists) is written before `lib`'s (which doesn't) — so this
    // failure happens only after a real changelog write has already landed
    // on disk. Exactly what rollback exists for.
    await mkdir(path.join(repo.dir, 'packages/lib/CHANGELOG.md'), {
      recursive: true,
    });

    const before = await repo.snapshot();
    const result = await repo.run(['version']);
    const after = await repo.snapshot();

    expect(after).toEqual(before);
    expect(await repo.version('app')).toBe('1.0.0');
    expect(await repo.version('lib')).toBe('1.0.0');
    expect(await repo.changesets('stable')).toEqual(['a.md']);

    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toContain('Release failed');
  });
});
