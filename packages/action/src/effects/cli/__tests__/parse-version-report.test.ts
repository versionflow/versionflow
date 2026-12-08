import { describe, expect, it } from 'vitest';
import { parseVersionReport } from '../parse-version-report.js';

describe('parseVersionReport', () => {
  it('reads a report and drops the keys it does not use', () => {
    const result = parseVersionReport({
      hasReleases: true,
      branch: 'main',
      flows: [
        {
          name: 'stable',
          type: 'stable',
          stage: null,
          prereleaseTag: null,
          pendingChangesets: [
            {
              file: '.versionflow/changesets/quiet-owls.md',
              packages: ['@acme/core'],
              bumpType: 'minor',
              changelogCategoryLabel: 'Features',
              excludeFromChangelog: false,
              message: 'Add retries.',
            },
          ],
          packagesToRelease: [
            {
              name: '@acme/core',
              currentVersion: '1.2.0',
              newVersion: '1.3.0',
              bumpType: 'minor',
              reasons: [],
              changesetFiles: ['.versionflow/changesets/quiet-owls.md'],
            },
          ],
        },
      ],
      packageJsonFiles: ['packages/core/package.json'],
      changelogFiles: ['packages/core/CHANGELOG.md'],
      flowStateFiles: [],
      removedChangesetFiles: ['.versionflow/changesets/quiet-owls.md'],
    });

    expect(result).toStrictEqual({
      ok: true,
      value: {
        hasReleases: true,
        flows: [
          {
            name: 'stable',
            pendingChangesets: [
              {
                file: '.versionflow/changesets/quiet-owls.md',
                packages: ['@acme/core'],
                changelogCategoryLabel: 'Features',
                excludeFromChangelog: false,
                message: 'Add retries.',
              },
            ],
            packagesToRelease: [
              {
                name: '@acme/core',
                currentVersion: '1.2.0',
                newVersion: '1.3.0',
              },
            ],
          },
        ],
        packageJsonFiles: ['packages/core/package.json'],
        changelogFiles: ['packages/core/CHANGELOG.md'],
        flowStateFiles: [],
        removedChangesetFiles: ['.versionflow/changesets/quiet-owls.md'],
      },
    });
  });

  it('names the field that has the wrong type', () => {
    const result = parseVersionReport({
      hasReleases: 'yes',
      flows: [],
      packageJsonFiles: [],
      changelogFiles: [],
      flowStateFiles: [],
      removedChangesetFiles: [],
    });

    expect(result).toStrictEqual({
      ok: false,
      problems: [expect.stringContaining('hasReleases')],
    });
  });
});
