import { describe, expect, test } from 'vitest';

import { resolveInitFlags } from '../resolve-init-flags.js';

describe('resolveInitFlags', () => {
  test('without flags and with a terminal, the config is prompted for', () => {
    expect(resolveInitFlags({}, true)).toEqual({ mode: 'prompt' });
  });

  test('--yes with a release branch writes the default config for that branch, trimmed', () => {
    expect(
      resolveInitFlags({ yes: true, releaseBranch: ' main ' }, false),
    ).toEqual({ mode: 'default', releaseBranch: 'main' });
  });

  test('--yes without --release-branch is a problem', () => {
    expect(resolveInitFlags({ yes: true }, true)).toEqual({
      problems: [
        '--release-branch is required with --yes: the release branch for the default flow, usually main.',
      ],
    });
  });

  test('--yes with a blank --release-branch is a problem', () => {
    expect(resolveInitFlags({ yes: true, releaseBranch: ' ' }, true)).toEqual({
      problems: ['--release-branch must not be empty'],
    });
  });

  test('--release-branch without --yes is a problem, with or without a terminal', () => {
    const expected = {
      problems: ['--release-branch can only be used together with --yes'],
    };

    expect(resolveInitFlags({ releaseBranch: 'main' }, true)).toEqual(expected);
    expect(resolveInitFlags({ releaseBranch: 'main' }, false)).toEqual(
      expected,
    );
  });

  test('without flags and without a terminal, both missing flags are reported at once', () => {
    expect(resolveInitFlags({}, false)).toEqual({
      problems: [
        '--yes is required when not running interactively',
        '--release-branch is required with --yes: the release branch for the default flow, usually main.',
      ],
    });
  });

  test('every problem with the flags is reported together', () => {
    expect(resolveInitFlags({ releaseBranch: '' }, true)).toEqual({
      problems: [
        '--release-branch can only be used together with --yes',
        '--release-branch must not be empty',
      ],
    });
  });
});
