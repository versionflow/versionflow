import { describe, expect, it } from 'vitest';
import { summarizePublishReport } from '../summarize-publish-report.js';

describe('summarizePublishReport', () => {
  it('lists only what this run published and tagged', () => {
    const summary = summarizePublishReport({
      success: false,
      packages: [
        {
          name: 'a',
          flow: 'stable',
          version: '1.1.0',
          tag: 'latest',
          outcome: 'published',
        },
        {
          name: 'b',
          flow: 'stable',
          version: '2.0.0',
          outcome: 'alreadyPublished',
        },
        {
          name: 'c',
          flow: 'stable',
          version: '3.0.0',
          tag: 'latest',
          outcome: 'failed',
        },
      ],
      gitTags: [
        { name: 'a@1.1.0', commit: 'a1b2c3', outcome: 'created' },
        { name: 'b@2.0.0', commit: 'a1b2c3', outcome: 'alreadyExists' },
      ],
    });

    expect(summary).toStrictEqual({
      published: true,
      publishedPackages: [
        { name: 'a', version: '1.1.0', tag: 'latest', flow: 'stable' },
      ],
      createdTags: ['a@1.1.0'],
    });
  });

  it('says nothing was published when no package was', () => {
    const summary = summarizePublishReport({
      success: true,
      packages: [],
      gitTags: [],
    });

    expect(summary).toStrictEqual({
      published: false,
      publishedPackages: [],
      createdTags: [],
    });
  });
});
