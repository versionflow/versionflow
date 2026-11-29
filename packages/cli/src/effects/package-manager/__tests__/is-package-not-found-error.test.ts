import { describe, expect, test } from 'vitest';

import { isPackageNotFoundError } from '../is-package-not-found-error.js';

/** What `<pm> view <pkg> versions --json` prints when the registry 404s. */
const NOT_FOUND_JSON = JSON.stringify({
  error: {
    code: 'E404',
    summary: 'Not Found - GET https://registry.npmjs.org/pkg-a - Not found',
    detail: "The requested resource 'pkg-a@*' could not be found",
  },
});

/** The same command when the registry cannot be reached at all. */
const UNREACHABLE_JSON = JSON.stringify({
  error: {
    code: 'ECONNREFUSED',
    summary:
      'FetchError: request to http://127.0.0.1:1/error-404 failed, reason: connect ECONNREFUSED 127.0.0.1:1',
    detail: 'If you are behind a proxy…',
  },
});

describe('isPackageNotFoundError', () => {
  test('reports a 404 from the error code the package manager prints', () => {
    expect(isPackageNotFoundError({ stdout: NOT_FOUND_JSON, stderr: '' })).toBe(
      true,
    );
  });

  test('does not mistake an unreachable registry for a missing package, even when the URL contains 404', () => {
    expect(
      isPackageNotFoundError({
        stdout: UNREACHABLE_JSON,
        stderr:
          'npm error code ECONNREFUSED\nnpm error FetchError: request to http://127.0.0.1:1/error-404 failed',
      }),
    ).toBe(false);
  });

  test('falls back to the error code in stderr when there is no JSON to read', () => {
    expect(
      isPackageNotFoundError({
        stdout: '',
        stderr: 'npm error code E404\nnpm error 404 Not Found',
      }),
    ).toBe(true);
  });

  test('recognises pnpm’s own fetch failure code', () => {
    expect(
      isPackageNotFoundError({
        stdout: '',
        stderr: 'ERR_PNPM_FETCH_404  GET https://registry.npmjs.org/pkg-a',
      }),
    ).toBe(true);
  });

  test('does not fall back to a bare 404 appearing anywhere in stderr', () => {
    expect(
      isPackageNotFoundError({
        stdout: '',
        stderr:
          'npm error code ECONNREFUSED\nnpm error request to http://reg/artifactory/api/npm/npm-404/pkg failed',
      }),
    ).toBe(false);
  });

  test('falls back to stderr when stdout is not JSON at all', () => {
    expect(
      isPackageNotFoundError({
        stdout: '<html>502 Bad Gateway</html>',
        stderr: 'npm error code E404',
      }),
    ).toBe(true);
  });
});
