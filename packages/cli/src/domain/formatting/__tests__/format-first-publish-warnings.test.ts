import { describe, expect, test } from 'vitest';

import { formatFirstPublishWarnings } from '../format-first-publish-warnings.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';
import { publishPlanEntry } from '../../../test-support/publish-plan-entry.js';

describe('formatFirstPublishWarnings', () => {
  test('warns for a never-published package going out under another tag', () => {
    const output = formatFirstPublishWarnings({
      packagesToPublish: [
        publishPlanEntry('pkg-a', { version: '1.0.0-next.0', tag: 'next' }),
      ],
      alreadyPublished: [],
      neverPublished: ['pkg-a'],
    });

    expect(stripAnsi(output ?? '')).toBe(
      '! pkg-a has never been published, so publishing it under next also points latest at 1.0.0-next.0.\n',
    );
  });

  test('does not warn when the tag is latest', () => {
    expect(
      formatFirstPublishWarnings({
        packagesToPublish: [
          publishPlanEntry('pkg-a', { version: '1.0.0-next.0', tag: 'latest' }),
        ],
        alreadyPublished: [],
        neverPublished: ['pkg-a'],
      }),
    ).toBeUndefined();
  });

  test('does not warn for a package the registry already has', () => {
    expect(
      formatFirstPublishWarnings({
        packagesToPublish: [
          publishPlanEntry('pkg-a', { version: '1.0.0-next.0', tag: 'next' }),
          publishPlanEntry('pkg-b', { version: '1.0.0-next.0', tag: 'next' }),
        ],
        alreadyPublished: [],
        neverPublished: ['pkg-b'],
      })?.includes('pkg-a'),
    ).toBe(false);
  });

  test('does not warn when the registry was not asked', () => {
    expect(
      formatFirstPublishWarnings({
        packagesToPublish: [
          publishPlanEntry('pkg-a', { version: '1.0.0-next.0', tag: 'next' }),
        ],
        alreadyPublished: [],
        neverPublished: undefined,
      }),
    ).toBeUndefined();
  });
});
