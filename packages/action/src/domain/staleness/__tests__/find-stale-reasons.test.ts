import { describe, expect, it } from 'vitest';
import { findStaleReasons } from '../find-stale-reasons.js';

describe('findStaleReasons', () => {
  it('names each rule that no longer holds', () => {
    expect(
      findStaleReasons({
        changesets: [
          { path: '.versionflow/stable/a.md', atCut: 'x', atTip: 'x' },
          { path: '.versionflow/stable/b.md', atCut: 'x', atTip: undefined },
          { path: '.versionflow/stable/c.md', atCut: 'x', atTip: 'y' },
        ],
        versions: [
          {
            path: 'packages/cli/package.json',
            atCut: '1.0.0',
            atTip: '1.0.1',
          },
        ],
        flowStates: [
          {
            path: '.versionflow/stable/state.json',
            atCut: undefined,
            atTip: '{}',
          },
        ],
      }),
    ).toEqual([
      'The changeset .versionflow/stable/b.md was removed from the base branch after the cut.',
      'The changeset .versionflow/stable/c.md changed on the base branch after the cut.',
      'The version in packages/cli/package.json changed on the base branch after the cut (1.0.0 to 1.0.1).',
      'The flow state file .versionflow/stable/state.json changed on the base branch after the cut.',
    ]);
  });

  it('finds nothing when versions and flow states are as they were at the cut', () => {
    expect(
      findStaleReasons({
        changesets: [],
        versions: [
          {
            path: 'packages/cli/package.json',
            atCut: '1.0.0',
            atTip: '1.0.0',
          },
        ],
        flowStates: [
          {
            path: '.versionflow/stable/state.json',
            atCut: undefined,
            atTip: undefined,
          },
        ],
      }),
    ).toEqual([]);
  });

  it('says a version that is gone from the base branch changed to none', () => {
    expect(
      findStaleReasons({
        changesets: [],
        versions: [
          {
            path: 'packages/cli/package.json',
            atCut: '1.0.0',
            atTip: undefined,
          },
        ],
        flowStates: [],
      }),
    ).toEqual([
      'The version in packages/cli/package.json changed on the base branch after the cut (1.0.0 to none).',
    ]);
  });
});
