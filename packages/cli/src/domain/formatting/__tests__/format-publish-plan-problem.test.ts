import { describe, expect, test } from 'vitest';

import { formatPublishPlanProblem } from '../format-publish-plan-problem.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';

describe('formatPublishPlanProblem', () => {
  test('names the package where a dependency cycle closes', () => {
    expect(
      stripAnsi(
        formatPublishPlanProblem(
          { kind: 'dependency-cycle', packageName: 'pkg-a' },
          '/repo',
        ),
      ),
    ).toBe(
      'Circular dependency detected involving package "pkg-a" while ordering packages for publishing.',
    );
  });

  test('names every package that would move latest backwards, between the headline and the hint', () => {
    expect(
      stripAnsi(
        formatPublishPlanProblem(
          {
            kind: 'latest-tag-regression',
            regressions: [
              {
                flow: 'stable',
                name: 'pkg-a',
                version: '1.2.0',
                registryLatest: '3.0.0',
              },
              {
                flow: 'internal',
                name: 'pkg-b',
                version: '2.0.0',
                registryLatest: '3.1.0',
              },
            ],
          },
          '/repo',
        ),
      ),
    ).toBe(
      [
        'Refusing to move the "latest" dist-tag to a lower version. Nothing was published.',
        '  pkg-a 1.2.0 (flow "stable") — "latest" is 3.0.0',
        '  pkg-b 2.0.0 (flow "internal") — "latest" is 3.1.0',
        'Releasing an older line from a maintenance branch? Set "distTag" on the stable flow in that branch\'s .versionflow/config.json (e.g. "v1-lts"). See https://versionflow.github.io/versionflow/guides/backporting',
      ].join('\n'),
    );
  });
});
