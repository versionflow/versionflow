import { describe, expect, test } from 'vitest';

import { buildChangesetReport } from '../build-changeset-report.js';

const REPOSITORY_ROOT = '/repo';

describe('buildChangesetReport', () => {
  test('reports one entry per written file, in write order, with the flow first', () => {
    const report = buildChangesetReport({
      workspaceRoot: REPOSITORY_ROOT,
      written: [
        {
          flow: 'product',
          changeset: {
            bumpType: 'patch',
            changelogCategoryLabel: 'Fixes',
            packages: ['app'],
            message: 'Fix links',
            absoluteFilePath: `${REPOSITORY_ROOT}/.versionflow/product/brave-otter-sing-1.md`,
          },
        },
        {
          flow: 'website',
          changeset: {
            bumpType: 'patch',
            changelogCategoryLabel: 'Fixes',
            packages: ['docs'],
            message: 'Fix links',
            absoluteFilePath: `${REPOSITORY_ROOT}/.versionflow/website/brave-otter-sing-1.md`,
          },
        },
      ],
    });

    expect(report).toEqual({
      changesets: [
        {
          flow: 'product',
          file: '.versionflow/product/brave-otter-sing-1.md',
          packages: ['app'],
          bumpType: 'patch',
          changelogCategoryLabel: 'Fixes',
          excludeFromChangelog: false,
          message: 'Fix links',
        },
        {
          flow: 'website',
          file: '.versionflow/website/brave-otter-sing-1.md',
          packages: ['docs'],
          bumpType: 'patch',
          changelogCategoryLabel: 'Fixes',
          excludeFromChangelog: false,
          message: 'Fix links',
        },
      ],
    });
    expect(Object.keys(report.changesets[0] ?? {})[0]).toBe('flow');
  });

  test('omits bumpType and changelogCategoryLabel for an excluded changeset', () => {
    const report = buildChangesetReport({
      workspaceRoot: REPOSITORY_ROOT,
      written: [
        {
          flow: 'product',
          changeset: {
            excludeFromChangelog: true,
            packages: ['app'],
            message: '  Tidy\n',
            absoluteFilePath: `${REPOSITORY_ROOT}/.versionflow/product/x.md`,
          },
        },
      ],
    });

    expect(report.changesets).toEqual([
      {
        flow: 'product',
        file: '.versionflow/product/x.md',
        packages: ['app'],
        excludeFromChangelog: true,
        message: 'Tidy',
      },
    ]);
  });

  test('reports an empty list when nothing was written', () => {
    expect(
      buildChangesetReport({ workspaceRoot: REPOSITORY_ROOT, written: [] }),
    ).toEqual({ changesets: [] });
  });
});
