import { describe, expect, test } from 'vitest';

import { isLatestTagRegression } from '../is-latest-tag-regression.js';

describe('isLatestTagRegression', () => {
  test('a version lower than the registry latest under latest is a regression', () => {
    expect(
      isLatestTagRegression({
        tag: 'latest',
        version: '1.2.0',
        registryLatest: '2.0.0',
      }),
    ).toBe(true);
  });

  test('the same version is not a regression', () => {
    expect(
      isLatestTagRegression({
        tag: 'latest',
        version: '2.0.0',
        registryLatest: '2.0.0',
      }),
    ).toBe(false);
  });

  test('a higher version is not a regression', () => {
    expect(
      isLatestTagRegression({
        tag: 'latest',
        version: '2.0.1',
        registryLatest: '2.0.0',
      }),
    ).toBe(false);
  });

  test('a prerelease of the registry latest is lower, so a regression', () => {
    expect(
      isLatestTagRegression({
        tag: 'latest',
        version: '2.0.0-next.1',
        registryLatest: '2.0.0',
      }),
    ).toBe(true);
  });

  test('a stable release of the registry latest prerelease is higher', () => {
    expect(
      isLatestTagRegression({
        tag: 'latest',
        version: '2.0.0',
        registryLatest: '2.0.0-next.1',
      }),
    ).toBe(false);
  });

  test('an earlier prerelease than the registry latest prerelease is a regression', () => {
    expect(
      isLatestTagRegression({
        tag: 'latest',
        version: '2.0.0-next.1',
        registryLatest: '2.0.0-next.2',
      }),
    ).toBe(true);
  });

  test('no latest on the registry is never a regression', () => {
    expect(
      isLatestTagRegression({
        tag: 'latest',
        version: '0.0.1',
        registryLatest: undefined,
      }),
    ).toBe(false);
  });

  test('a dist-tag other than latest is never a regression', () => {
    expect(
      isLatestTagRegression({
        tag: 'v1-lts',
        version: '1.2.0',
        registryLatest: '2.0.0',
      }),
    ).toBe(false);
  });

  test('a registry latest that is not valid SemVer is never a regression', () => {
    expect(
      isLatestTagRegression({
        tag: 'latest',
        version: '1.2.0',
        registryLatest: 'not-a-version',
      }),
    ).toBe(false);
  });

  test('a version that is not valid SemVer is never a regression', () => {
    expect(
      isLatestTagRegression({
        tag: 'latest',
        version: 'not-a-version',
        registryLatest: '2.0.0',
      }),
    ).toBe(false);
  });
});
