import { describe, expect, test } from 'vitest';

import type {
  BumpIntents,
  PackageFlowMap,
} from '../../../shared/types/release.js';
import type { PackagesState } from '../../../shared/types/packages-state.js';
import { addDependentBumpIntents } from '../add-dependent-bump-intents.js';
import { intent } from './intent.js';
import { packageDetails } from '../../../test-support/package-details.js';

const FLOWS: PackageFlowMap = {
  'pkg-a': {},
  'pkg-b': {},
  'pkg-c': {},
};

describe('addDependentBumpIntents', () => {
  test('patch-bumps a dependent whose range the new version leaves', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };

    const intents: BumpIntents = { 'pkg-a': intent('major') };
    const changed = addDependentBumpIntents(intents, packagesState, FLOWS);

    expect(changed).toBe(true);
    expect(intents['pkg-b']).toEqual({
      bumpType: 'patch',
      messagesPerCategory: {},
    });
  });

  test('leaves a dependent alone when the new version stays in range', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };

    const intents: BumpIntents = { 'pkg-a': intent('minor') };

    expect(addDependentBumpIntents(intents, packagesState, FLOWS)).toBe(false);
    expect(intents['pkg-b']).toBeUndefined();
  });

  test('never bumps a dev-only dependent, and does not walk past it', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'dev', versionSpecifier: '^1.0.0' }],
        },
        dependents: ['pkg-c'],
      }),
      'pkg-c': packageDetails('pkg-c', '1.0.0', {
        dependencies: {
          'pkg-b': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };

    const intents: BumpIntents = { 'pkg-a': intent('major') };
    addDependentBumpIntents(intents, packagesState, FLOWS);

    expect(intents['pkg-b']).toBeUndefined();
    expect(intents['pkg-c']).toBeUndefined();
  });

  test('walks transitively', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: 'workspace:*' }],
        },
        dependents: ['pkg-c'],
      }),
      'pkg-c': packageDetails('pkg-c', '1.0.0', {
        dependencies: {
          'pkg-b': [{ type: 'prod', versionSpecifier: 'workspace:*' }],
        },
      }),
    };

    const intents: BumpIntents = { 'pkg-a': intent('minor') };
    addDependentBumpIntents(intents, packagesState, FLOWS);

    expect(intents['pkg-b']?.bumpType).toBe('patch');
    expect(intents['pkg-c']?.bumpType).toBe('patch');
  });

  test('ignores dependents outside the flows being released', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-z'] }),
      'pkg-z': packageDetails('pkg-z', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };

    const intents: BumpIntents = { 'pkg-a': intent('major') };

    expect(addDependentBumpIntents(intents, packagesState, FLOWS)).toBe(false);
    expect(intents['pkg-z']).toBeUndefined();
  });

  test('does not downgrade a dependent that already holds a higher bump type', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };

    const intents: BumpIntents = {
      'pkg-a': intent('major'),
      'pkg-b': intent('major'),
    };

    expect(addDependentBumpIntents(intents, packagesState, FLOWS)).toBe(false);
    expect(intents['pkg-b']?.bumpType).toBe('major');
  });

  test('uses the flow prerelease tag when deciding whether a range breaks', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: '^1.0.0' }],
        },
      }),
    };

    // pkg-a@1.0.0 + patch + tag `next` is 1.1.0-next.0, which does not satisfy
    // ^1.0.0 (a prerelease never satisfies a range that has no prerelease).
    const intents: BumpIntents = { 'pkg-a': intent('patch') };

    addDependentBumpIntents(intents, packagesState, {
      'pkg-a': { prereleaseTag: 'next' },
      'pkg-b': { prereleaseTag: 'next' },
    });

    expect(intents['pkg-b']).toEqual({
      bumpType: 'patch',
      messagesPerCategory: {},
    });
  });

  test.each([
    'file:../pkg-a',
    'link:../pkg-a',
    'npm:@x/pkg-a@^1.0.0',
    'github:x/pkg-a',
    'git+https://github.com/x/pkg-a.git',
    'https://example.com/pkg-a.tgz',
    'next',
    'latest',
    'workspace:../pkg-a',
  ])('does not bump a dependent with a %s specifier', (specifier) => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [{ type: 'prod', versionSpecifier: specifier }],
        },
      }),
    };

    const intents: BumpIntents = { 'pkg-a': intent('major') };

    expect(addDependentBumpIntents(intents, packagesState, FLOWS)).toBe(false);
    expect(intents['pkg-b']).toBeUndefined();
  });

  test('bumps a dependent when the prod edge breaks, even if it is also a dev dependency', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [
            { type: 'prod', versionSpecifier: '^1.0.0' },
            { type: 'dev', versionSpecifier: '^1.0.0' },
          ],
        },
      }),
    };

    const intents: BumpIntents = { 'pkg-a': intent('major') };

    expect(addDependentBumpIntents(intents, packagesState, FLOWS)).toBe(true);
    expect(intents['pkg-b']).toEqual({
      bumpType: 'patch',
      messagesPerCategory: {},
    });
  });

  test('leaves a peer + dev dependent alone when only the dev range breaks', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [
            { type: 'dev', versionSpecifier: '^1.2.0' },
            { type: 'peer', versionSpecifier: '>=1.0.0' },
          ],
        },
      }),
    };

    const intents: BumpIntents = { 'pkg-a': intent('major') };

    expect(addDependentBumpIntents(intents, packagesState, FLOWS)).toBe(false);
    expect(intents['pkg-b']).toBeUndefined();
  });

  test('bumps a peer + dev dependent when the peer range breaks', () => {
    const packagesState: PackagesState = {
      'pkg-a': packageDetails('pkg-a', '1.0.0', { dependents: ['pkg-b'] }),
      'pkg-b': packageDetails('pkg-b', '1.0.0', {
        dependencies: {
          'pkg-a': [
            { type: 'dev', versionSpecifier: '^1.2.0' },
            { type: 'peer', versionSpecifier: '^1.0.0' },
          ],
        },
      }),
    };

    const intents: BumpIntents = { 'pkg-a': intent('major') };

    expect(addDependentBumpIntents(intents, packagesState, FLOWS)).toBe(true);
    expect(intents['pkg-b']?.bumpType).toBe('patch');
  });
});
