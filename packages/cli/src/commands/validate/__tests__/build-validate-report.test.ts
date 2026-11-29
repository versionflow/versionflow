import { describe, expect, test } from 'vitest';

import { buildValidateReport } from '../build-validate-report.js';

const REPOSITORY_ROOT = '/repo';

describe('buildValidateReport', () => {
  test('reports valid with no problems when there are no problem groups', () => {
    expect(
      buildValidateReport({
        problemGroups: [],
        workspaceRoot: REPOSITORY_ROOT,
      }),
    ).toEqual({ valid: true, problems: [] });
  });

  test('flattens groups into problems with repo-relative files, in group order', () => {
    const report = buildValidateReport({
      problemGroups: [
        {
          fileAbsolutePath: '/repo/.versionflow/stable/a.md',
          activity: 'validating changeset',
          problems: [
            {
              message: 'Property is required',
              location: { kind: 'json', value: 'bumpType' },
            },
            { message: 'Invalid changeset file format' },
          ],
        },
        {
          fileAbsolutePath: '/repo/.versionflow/next/b.md',
          activity: 'validating changeset',
          problems: [
            {
              message: 'Package "x" does not exist in the workspace.',
              location: { kind: 'json', value: 'packages' },
            },
          ],
        },
      ],
      workspaceRoot: REPOSITORY_ROOT,
    });

    expect(report).toEqual({
      valid: false,
      problems: [
        {
          file: '.versionflow/stable/a.md',
          message: 'Property is required',
          path: 'bumpType',
        },
        {
          file: '.versionflow/stable/a.md',
          message: 'Invalid changeset file format',
        },
        {
          file: '.versionflow/next/b.md',
          message: 'Package "x" does not exist in the workspace.',
          path: 'packages',
        },
      ],
    });
  });

  test('omits path entirely when a problem has no JSON location', () => {
    const [problem] = buildValidateReport({
      problemGroups: [
        {
          fileAbsolutePath: '/repo/.versionflow/config.json',
          activity: 'resolving config',
          problems: [{ message: 'Broken' }],
        },
      ],
      workspaceRoot: REPOSITORY_ROOT,
    }).problems;

    expect(Object.keys(problem ?? {})).toEqual(['file', 'message']);
  });

  test('folds a file location into the message', () => {
    const [problem] = buildValidateReport({
      problemGroups: [
        {
          fileAbsolutePath: '/repo/.versionflow/config.json',
          activity: 'resolving config',
          problems: [
            {
              message: 'Broken',
              location: {
                kind: 'file',
                value: '/repo/packages/a/package.json',
              },
            },
          ],
        },
      ],
      workspaceRoot: REPOSITORY_ROOT,
    }).problems;

    expect(problem).toEqual({
      file: '.versionflow/config.json',
      message: 'Broken in packages/a/package.json',
    });
  });

  test('strips terminal color codes from messages', () => {
    const [problem] = buildValidateReport({
      problemGroups: [
        {
          fileAbsolutePath: '/repo/.versionflow/stable/a.md',
          activity: 'validating changeset',
          problems: [{ message: 'Package "\u001b[1mapp\u001b[22m" is bad' }],
        },
      ],
      workspaceRoot: REPOSITORY_ROOT,
    }).problems;

    expect(problem?.message).toBe('Package "app" is bad');
  });
});
