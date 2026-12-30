import { describe, expect, it } from 'vitest';
import { planOutputRelease } from '../plan-output-release.js';

describe('planOutputRelease', () => {
  it('releases the first version when there are no tags', () => {
    expect(planOutputRelease({ version: '1.0.0', tags: [] })).toEqual({
      state: 'release',
    });
  });

  it('releases a version newer than every tag', () => {
    expect(
      planOutputRelease({ version: '1.2.0', tags: ['v1.0.0', 'v1.1.0', 'v1'] }),
    ).toEqual({ state: 'release' });
  });

  it('reports a version whose tag exists as released', () => {
    expect(
      planOutputRelease({ version: '1.1.0', tags: ['v1.0.0', 'v1.1.0', 'v1'] }),
    ).toEqual({ state: 'released' });
  });

  it('skips version 0.0.0', () => {
    expect(planOutputRelease({ version: '0.0.0', tags: [] })).toEqual({
      state: 'skip',
      reason: 'Version 0.0.0 is not a release.',
    });
  });

  it('skips a version older than the highest tag, comparing numbers', () => {
    expect(
      planOutputRelease({ version: '1.1.0', tags: ['v1.0.0', 'v1.10.0'] }),
    ).toEqual({
      state: 'skip',
      reason: 'v1.1.0 is older than v1.10.0, which is already released.',
    });
  });

  it('rejects a version that is not plain x.y.z', () => {
    expect(planOutputRelease({ version: '1.1.0-next.0', tags: [] })).toEqual({
      state: 'invalid',
      problem: 'The version "1.1.0-next.0" is not a plain x.y.z version.',
    });
  });

  it('ignores tags that are not of the form v<x.y.z>', () => {
    expect(
      planOutputRelease({
        version: '1.0.0',
        tags: ['v1', 'v2', 'latest', 'v9.9'],
      }),
    ).toEqual({ state: 'release' });
  });
});
