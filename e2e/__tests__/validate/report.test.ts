import { describe, expect, it } from 'vitest';

import type { FixtureFlows } from '@versionflow/test-fixtures/fixture';
import { createRepo } from '@versionflow/test-fixtures/repo';
import { parseValidateReport } from '../../src/parse-validate-report.js';
import path from 'node:path';
import { writeFile } from 'node:fs/promises';

const FLOWS: FixtureFlows = {
  stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
};

describe('validate — the JSON report', () => {
  it('reports valid with no problems and exit 0', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: FLOWS,
      changesets: {
        stable: [
          {
            bumpType: 'minor',
            packages: ['app'],
            changelogCategoryLabel: 'Feature',
          },
        ],
      },
      branch: 'feature/thing',
    });

    const result = await repo.run(['validate', '--json']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout.endsWith('}\n')).toBe(true);
    expect(parseValidateReport(result.stdout)).toEqual({
      valid: true,
      problems: [],
    });
    expect(result.stderr).toBe('');
  });

  it('lists every problem with its repo-relative file and path, and exits 1', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' }, lib: { version: '1.0.0' } },
      flows: FLOWS,
      changesets: {
        stable: [
          {
            bumpType: 'patch',
            packages: ['ghost', 'lib'],
            changelogCategoryLabel: 'Fix',
          },
          { packages: ['app'], changelogCategoryLabel: 'Fix' },
        ],
      },
      branch: 'feature/thing',
    });

    const result = await repo.run(['validate', '--json']);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toBe('');
    expect(parseValidateReport(result.stdout)).toEqual({
      valid: false,
      problems: [
        {
          file: '.versionflow/stable/a.md',
          message: `Package "${repo.packageName('ghost')}" does not exist in the workspace.`,
          path: 'packages',
        },
        {
          file: '.versionflow/stable/a.md',
          message: `Package "${repo.packageName('lib')}" is not included in "stable" release flow config "include" array.`,
          path: 'packages',
        },
        {
          file: '.versionflow/stable/b.md',
          message: expect.any(String) as string,
          path: 'bumpType',
        },
      ],
    });
  });

  it('reports config problems as data rather than exiting with text', async () => {
    const repo = await createRepo({
      packages: { app: { version: '1.0.0' } },
      flows: FLOWS,
      branch: 'feature/thing',
    });
    await writeFile(
      path.join(repo.dir, '.versionflow', 'config.json'),
      '{ not json',
      'utf-8',
    );

    const result = await repo.run(['validate', '--json']);
    const report = parseValidateReport(result.stdout);

    expect(result.exitCode).toBe(1);
    expect(report.valid).toBe(false);
    expect(report.problems.length).toBeGreaterThan(0);
    expect(
      report.problems.every(
        (problem) => problem.file === '.versionflow/config.json',
      ),
    ).toBe(true);
  });
});
