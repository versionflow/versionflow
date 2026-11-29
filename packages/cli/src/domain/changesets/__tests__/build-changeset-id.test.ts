import { describe, expect, test } from 'vitest';

import { buildChangesetId } from '../build-changeset-id.js';

describe('buildChangesetId', () => {
  test('joins an adjective, a noun and a verb with the last four digits of the timestamp', () => {
    expect(buildChangesetId([0, 0, 0], 1763400000684)).toBe(
      'able-ant-bake-0684',
    );
    expect(buildChangesetId([2, 5, 7], 1763400001234)).toBe(
      'ample-bee-dance-1234',
    );
  });

  test('wraps a number past the end of a word list', () => {
    // There are 64 adjectives, 64 nouns and 40 verbs: one past the end, three
    // times the length, and two past the end.
    expect(buildChangesetId([65, 192, 42], 0)).toBe('agile-ant-carry-0000');
  });

  test('every word is lowercase letters only, so an id is three words and a number', () => {
    // 64 covers every index of the longest word list.
    const ids = Array.from({ length: 64 }, (_, index) =>
      buildChangesetId([index, index, index], 0),
    );

    expect(ids.filter((id) => !/^[a-z]+-[a-z]+-[a-z]+-0000$/.test(id))).toEqual(
      [],
    );
  });

  test('pads a short timestamp to four digits', () => {
    expect(buildChangesetId([0, 0, 0], 5)).toMatch(/-0005$/);
  });
});
