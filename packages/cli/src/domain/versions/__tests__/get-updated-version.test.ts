import { describe, expect, test } from 'vitest';

import { getUpdatedVersion } from '../get-updated-version.js';

describe('getUpdatedVersion', () => {
  describe('stable version bumps', () => {
    test('patch bump from a stable version', () => {
      expect(getUpdatedVersion('1.2.3', 'patch')).toBe('1.2.4');
      expect(getUpdatedVersion('1.0.0', 'patch')).toBe('1.0.1');
      expect(getUpdatedVersion('0.0.0', 'patch')).toBe('0.0.1');
      expect(getUpdatedVersion('1.0.999', 'patch')).toBe('1.0.1000');
    });

    test('minor bump from a stable version', () => {
      expect(getUpdatedVersion('1.2.3', 'minor')).toBe('1.3.0');
      expect(getUpdatedVersion('1.0.0', 'minor')).toBe('1.1.0');
      expect(getUpdatedVersion('0.0.0', 'minor')).toBe('0.1.0');
      expect(getUpdatedVersion('1.0.999', 'minor')).toBe('1.1.0');
    });

    test('major bump from a stable version', () => {
      expect(getUpdatedVersion('1.2.3', 'major')).toBe('2.0.0');
      expect(getUpdatedVersion('1.0.0', 'major')).toBe('2.0.0');
      expect(getUpdatedVersion('0.0.0', 'major')).toBe('1.0.0');
      expect(getUpdatedVersion('1.0.999', 'major')).toBe('2.0.0');
    });

    test('any bump from a prerelease version should remove the prerelease tag and reset to the stable version', () => {
      expect(getUpdatedVersion('1.2.3-next.0', 'patch')).toBe('1.2.3');
      expect(getUpdatedVersion('1.2.3-next.0', 'minor')).toBe('1.2.3');
      expect(getUpdatedVersion('1.2.3-next.0', 'major')).toBe('1.2.3');
      expect(getUpdatedVersion('1.0.0-beta.5', 'patch')).toBe('1.0.0');
      expect(getUpdatedVersion('1.0.0-beta.5', 'minor')).toBe('1.0.0');
      expect(getUpdatedVersion('1.0.0-beta.5', 'major')).toBe('1.0.0');
    });
  });

  describe('prerelease version bumps', () => {
    test('patch bump from a stable version', () => {
      expect(getUpdatedVersion('1.2.3', 'patch', 'next')).toBe('1.3.0-next.0');
      expect(getUpdatedVersion('1.0.0', 'patch', 'next')).toBe('1.1.0-next.0');
      expect(getUpdatedVersion('0.0.0', 'patch', 'next')).toBe('0.1.0-next.0');
      expect(getUpdatedVersion('1.0.999', 'patch', 'next')).toBe(
        '1.1.0-next.0',
      );
    });

    test('minor bump from a stable version', () => {
      expect(getUpdatedVersion('1.2.3', 'minor', 'next')).toBe('1.3.0-next.0');
      expect(getUpdatedVersion('1.0.0', 'minor', 'next')).toBe('1.1.0-next.0');
      expect(getUpdatedVersion('0.0.0', 'minor', 'next')).toBe('0.1.0-next.0');
      expect(getUpdatedVersion('1.0.999', 'minor', 'next')).toBe(
        '1.1.0-next.0',
      );
    });
    test('major bump from a stable version', () => {
      expect(getUpdatedVersion('1.2.3', 'major', 'next')).toBe('2.0.0-next.0');
      expect(getUpdatedVersion('1.0.0', 'major', 'next')).toBe('2.0.0-next.0');
      expect(getUpdatedVersion('0.0.0', 'major', 'next')).toBe('1.0.0-next.0');
      expect(getUpdatedVersion('1.0.999', 'major', 'next')).toBe(
        '2.0.0-next.0',
      );
    });

    test('patch bump from a prerelease version in current stage', () => {
      expect(getUpdatedVersion('1.2.0-next.0', 'patch', 'next')).toBe(
        '1.2.0-next.1',
      );
      expect(getUpdatedVersion('1.2.0-next.4', 'patch', 'next')).toBe(
        '1.2.0-next.5',
      );
      // This is an invalid version but we should still be able to handle it and increment the prerelease tag
      expect(getUpdatedVersion('1.2.3-next.4', 'patch', 'next')).toBe(
        '1.2.3-next.5',
      );
    });

    test('minor bump from a prerelease version in current stage', () => {
      expect(getUpdatedVersion('1.2.0-next.0', 'minor', 'next')).toBe(
        '1.2.0-next.1',
      );
      expect(getUpdatedVersion('1.2.0-next.4', 'minor', 'next')).toBe(
        '1.2.0-next.5',
      );
      // Patch version should be reset to 0 when doing a minor bump
      expect(getUpdatedVersion('1.2.3-next.4', 'minor', 'next')).toBe(
        '1.3.0-next.5',
      );
    });

    test('major bump from a prerelease version in current stage', () => {
      expect(getUpdatedVersion('1.2.0-next.0', 'major', 'next')).toBe(
        '2.0.0-next.1',
      );
      expect(getUpdatedVersion('1.0.0-next.0', 'major', 'next')).toBe(
        '1.0.0-next.1',
      );
    });

    test('patch bump from a prerelease version of a different stage', () => {
      expect(getUpdatedVersion('1.2.0-next.0', 'patch', 'beta')).toBe(
        '1.2.0-beta.0',
      );
      expect(getUpdatedVersion('1.2.0-next.4', 'patch', 'beta')).toBe(
        '1.2.0-beta.0',
      );
      // Not a version a prerelease stage produces, but the new stage still starts at .0
      expect(getUpdatedVersion('1.2.3-next.4', 'patch', 'beta')).toBe(
        '1.2.3-beta.0',
      );
    });

    test('minor bump from a prerelease version of a different stage', () => {
      expect(getUpdatedVersion('1.2.0-next.0', 'minor', 'beta')).toBe(
        '1.2.0-beta.0',
      );
      expect(getUpdatedVersion('1.2.0-next.4', 'minor', 'beta')).toBe(
        '1.2.0-beta.0',
      );
      // Not a version a prerelease stage produces, but the new stage still starts at .0
      expect(getUpdatedVersion('1.2.3-next.4', 'minor', 'beta')).toBe(
        '1.3.0-beta.0',
      );
    });
    test('major bump from a prerelease version of a different stage', () => {
      expect(getUpdatedVersion('1.2.0-next.0', 'major', 'beta')).toBe(
        '2.0.0-beta.0',
      );
      expect(getUpdatedVersion('1.0.0-next.0', 'major', 'beta')).toBe(
        '1.0.0-beta.0',
      );
      expect(getUpdatedVersion('2.0.0-next.15', 'major', 'beta')).toBe(
        '2.0.0-beta.0',
      );
    });
  });
});
