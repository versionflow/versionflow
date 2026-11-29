import { describe, expect, test } from 'vitest';

import type { GitTagCandidate } from '../../../shared/types/git-tags.js';
import { planGitTags } from '../plan-git-tags.js';

const HEAD = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);

function candidate(
  packageName: string,
  reason: GitTagCandidate['reason'],
): GitTagCandidate {
  return { flow: 'main', packageName, version: '1.0.0', reason };
}

describe('planGitTags', () => {
  test('a missing tag is pending on HEAD, for any reason', () => {
    expect(
      planGitTags({
        candidates: [
          candidate('@s/published', 'published'),
          candidate('@s/caught-up', 'catchUp'),
        ],
        existingTagCommits: new Map(),
        headCommit: HEAD,
      }),
    ).toEqual([
      {
        name: '@s/published@1.0.0',
        package: '@s/published',
        flow: 'main',
        version: '1.0.0',
        commit: HEAD,
        outcome: 'pending',
      },
      {
        name: '@s/caught-up@1.0.0',
        package: '@s/caught-up',
        flow: 'main',
        version: '1.0.0',
        commit: HEAD,
        outcome: 'pending',
      },
    ]);
  });

  test('a tag already on HEAD is skipped', () => {
    const [tag] = planGitTags({
      candidates: [candidate('a', 'published')],
      existingTagCommits: new Map([['a@1.0.0', HEAD]]),
      headCommit: HEAD,
    });

    expect(tag).toMatchObject({
      outcome: 'alreadyExists',
      existingCommit: HEAD,
    });
  });

  test('a just-published version tagged on another commit is a conflict', () => {
    const [tag] = planGitTags({
      candidates: [candidate('a', 'published')],
      existingTagCommits: new Map([['a@1.0.0', OTHER]]),
      headCommit: HEAD,
    });

    expect(tag).toMatchObject({
      outcome: 'conflict',
      commit: HEAD,
      existingCommit: OTHER,
    });
  });

  test('a catch-up version tagged on an older commit is not a conflict', () => {
    const [tag] = planGitTags({
      candidates: [candidate('a', 'catchUp')],
      existingTagCommits: new Map([['a@1.0.0', OTHER]]),
      headCommit: HEAD,
    });

    expect(tag).toMatchObject({
      outcome: 'alreadyExists',
      existingCommit: OTHER,
    });
  });

  test('no candidates, no tags', () => {
    expect(
      planGitTags({
        candidates: [],
        existingTagCommits: new Map(),
        headCommit: HEAD,
      }),
    ).toEqual([]);
  });
});
