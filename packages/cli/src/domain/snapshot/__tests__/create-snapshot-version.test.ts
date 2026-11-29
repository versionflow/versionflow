import { describe, expect, it } from 'vitest';
import { createSnapshotVersion } from '../create-snapshot-version.js';

describe('createSnapshotVersion', () => {
  it.each([
    ['2026-10-20T14:30:05.123Z', '0.0.0-20261020143005'],
    ['2026-01-02T03:04:05Z', '0.0.0-20260102030405'],
    ['2026-10-20T23:30:05+05:00', '0.0.0-20261020183005'],
  ])('formats %s as %s', (iso, expected) => {
    expect(createSnapshotVersion(new Date(iso))).toBe(expected);
  });
});
