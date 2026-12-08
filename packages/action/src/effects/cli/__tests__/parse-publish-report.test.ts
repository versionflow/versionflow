import { describe, expect, it } from 'vitest';
import { parsePublishReport } from '../parse-publish-report.js';

describe('parsePublishReport', () => {
  it('reads a report and drops the keys it does not use', () => {
    const result = parsePublishReport({
      dryRun: false,
      cancelled: false,
      branch: 'main',
      success: true,
      packages: [
        {
          name: '@acme/core',
          flow: 'stable',
          version: '1.3.0',
          tag: 'latest',
          registry: 'https://registry.npmjs.org/',
          outcome: 'published',
        },
      ],
      gitTags: [
        {
          name: '@acme/core@1.3.0',
          package: '@acme/core',
          flow: 'stable',
          version: '1.3.0',
          commit: 'a1b2c3',
          outcome: 'created',
        },
      ],
    });

    expect(result).toStrictEqual({
      ok: true,
      value: {
        success: true,
        packages: [
          {
            name: '@acme/core',
            flow: 'stable',
            version: '1.3.0',
            tag: 'latest',
            outcome: 'published',
          },
        ],
        gitTags: [
          { name: '@acme/core@1.3.0', commit: 'a1b2c3', outcome: 'created' },
        ],
      },
    });
  });

  it('reads a report without git tags as having none', () => {
    const result = parsePublishReport({ success: true, packages: [] });

    expect(result).toStrictEqual({
      ok: true,
      value: { success: true, packages: [], gitTags: [] },
    });
  });

  it('names the field that has an unknown value', () => {
    const result = parsePublishReport({
      success: true,
      packages: [
        { name: 'a', flow: 'stable', version: '1.0.0', outcome: 'lost' },
      ],
    });

    expect(result).toStrictEqual({
      ok: false,
      problems: [expect.stringContaining('packages.0.outcome')],
    });
  });
});
