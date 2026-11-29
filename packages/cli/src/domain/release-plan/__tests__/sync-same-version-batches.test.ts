import { describe, expect, test } from 'vitest';

import type { BumpIntents } from '../../../shared/types/release.js';
import type { SameVersionBatch } from '../same-version-batch.js';
import { syncSameVersionBatches } from '../sync-same-version-batches.js';
import { intent } from './intent.js';

const BATCH: SameVersionBatch[] = [
  { flowName: 'stable', batchIndex: 0, packages: ['pkg-a', 'pkg-b', 'pkg-c'] },
];

describe('syncSameVersionBatches', () => {
  test('gives every member the highest bump type held in the batch', () => {
    const intents: BumpIntents = {
      'pkg-a': intent('patch'),
      'pkg-b': intent('minor'),
    };

    const changed = syncSameVersionBatches(intents, BATCH);

    expect(changed).toBe(true);
    expect(intents['pkg-a']?.bumpType).toBe('minor');
    expect(intents['pkg-b']?.bumpType).toBe('minor');
    expect(intents['pkg-c']?.bumpType).toBe('minor');
  });

  test('adds untouched members with no changelog messages', () => {
    const intents: BumpIntents = {
      'pkg-a': {
        bumpType: 'major',
        messagesPerCategory: { Features: ['Add a thing'] },
      },
    };

    syncSameVersionBatches(intents, BATCH);

    expect(intents['pkg-c']).toEqual({
      bumpType: 'major',
      messagesPerCategory: {},
    });
  });

  test('leaves the batch alone when no member is being released', () => {
    const intents: BumpIntents = {};

    expect(syncSameVersionBatches(intents, BATCH)).toBe(false);
    expect(intents).toEqual({});
  });

  test('reports no change when every member already holds the shared bump type', () => {
    const intents: BumpIntents = {
      'pkg-a': intent('minor'),
      'pkg-b': intent('minor'),
      'pkg-c': intent('minor'),
    };

    expect(syncSameVersionBatches(intents, BATCH)).toBe(false);
  });

  test('never downgrades a member that already holds a higher bump type', () => {
    const intents: BumpIntents = {
      'pkg-a': intent('major'),
      'pkg-b': intent('patch'),
    };

    syncSameVersionBatches(intents, BATCH);

    expect(intents['pkg-a']?.bumpType).toBe('major');
    expect(intents['pkg-b']?.bumpType).toBe('major');
  });

  test('keeps the changelog messages a member already had', () => {
    const intents: BumpIntents = {
      'pkg-a': {
        bumpType: 'patch',
        messagesPerCategory: { Fixes: ['Fix a thing'] },
      },
      'pkg-b': intent('major'),
    };

    syncSameVersionBatches(intents, BATCH);

    expect(intents['pkg-a']?.messagesPerCategory).toEqual({
      Fixes: ['Fix a thing'],
    });
  });

  test('handles several batches independently', () => {
    const intents: BumpIntents = { 'pkg-a': intent('minor') };

    syncSameVersionBatches(intents, [
      { flowName: 'stable', batchIndex: 0, packages: ['pkg-a', 'pkg-b'] },
      { flowName: 'stable', batchIndex: 1, packages: ['pkg-x', 'pkg-y'] },
    ]);

    expect(intents['pkg-b']?.bumpType).toBe('minor');
    expect(intents['pkg-x']).toBeUndefined();
    expect(intents['pkg-y']).toBeUndefined();
  });
});
