import type {
  PublishPlan,
  PublishResults,
} from '../../../shared/types/publish.js';
import { describe, expect, test } from 'vitest';

import type { VersionflowConfig } from '@versionflow/config';
import { collectGitTagCandidates } from '../collect-git-tag-candidates.js';
import { publishPlanEntry } from '../../../test-support/publish-plan-entry.js';

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    main: {
      type: 'stable',
      releaseBranch: 'main',
      include: ['a', 'b', 'c', 'd', 'e'],
    },
    off: {
      type: 'stable',
      releaseBranch: 'main',
      include: ['x'],
      gitTags: false,
    },
  },
};

const PLAN: PublishPlan = {
  packagesToPublish: [
    publishPlanEntry('a'),
    publishPlanEntry('b'),
    publishPlanEntry('c'),
  ],
  alreadyPublished: [{ flow: 'main', name: 'd', version: '0.9.0' }],
};

const PRIVATE_PACKAGES = [{ flow: 'main', name: 'e', version: '2.0.0' }];

describe('collectGitTagCandidates', () => {
  test('published, then already published, then private', () => {
    const results: PublishResults = {
      published: [
        { flow: 'main', name: 'a', version: '1.0.0', tag: 'latest' },
        { flow: 'main', name: 'b', version: '1.0.0', tag: 'latest' },
        { flow: 'main', name: 'c', version: '1.0.0', tag: 'latest' },
      ],
      failed: [],
      skipped: [],
    };

    expect(
      collectGitTagCandidates({
        config: CONFIG,
        plan: PLAN,
        results,
        privatePackages: PRIVATE_PACKAGES,
      }),
    ).toEqual([
      { flow: 'main', packageName: 'a', version: '1.0.0', reason: 'published' },
      { flow: 'main', packageName: 'b', version: '1.0.0', reason: 'published' },
      { flow: 'main', packageName: 'c', version: '1.0.0', reason: 'published' },
      { flow: 'main', packageName: 'd', version: '0.9.0', reason: 'catchUp' },
      { flow: 'main', packageName: 'e', version: '2.0.0', reason: 'catchUp' },
    ]);
  });

  test('failed and skipped packages get no tag', () => {
    const results: PublishResults = {
      published: [{ flow: 'main', name: 'a', version: '1.0.0', tag: 'latest' }],
      failed: [{ flow: 'main', name: 'b', version: '1.0.0', error: 'boom' }],
      skipped: [{ flow: 'main', name: 'c', version: '1.0.0' }],
    };

    const names = collectGitTagCandidates({
      config: CONFIG,
      plan: PLAN,
      results,
      privatePackages: PRIVATE_PACKAGES,
    }).map((candidate) => candidate.packageName);

    expect(names).toEqual(['a', 'd', 'e']);
  });

  test('without results, the packages the plan would publish stand in', () => {
    const names = collectGitTagCandidates({
      config: CONFIG,
      plan: PLAN,
      results: undefined,
      privatePackages: [],
    }).map((candidate) => [candidate.packageName, candidate.reason]);

    expect(names).toEqual([
      ['a', 'published'],
      ['b', 'published'],
      ['c', 'published'],
      ['d', 'catchUp'],
    ]);
  });

  test('flows with gitTags: false are left out', () => {
    const candidates = collectGitTagCandidates({
      config: CONFIG,
      plan: {
        packagesToPublish: [publishPlanEntry('x', { flow: 'off' })],
        alreadyPublished: [{ flow: 'off', name: 'y', version: '1.0.0' }],
      },
      results: undefined,
      privatePackages: [{ flow: 'off', name: 'z', version: '1.0.0' }],
    });

    expect(candidates).toEqual([]);
  });
});
