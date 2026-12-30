import { describe, expect, it } from 'vitest';
import { parseReleaseInputs } from '../parse-release-inputs.js';

describe('parseReleaseInputs', () => {
  it('fills the defaults for empty inputs and leaves an empty token unset in plan mode', () => {
    expect(
      parseReleaseInputs({
        mode: 'plan',
        token: '',
        'output-repository': 'versionflow/action',
        'source-directory': '',
        'package-directory': '',
      }),
    ).toEqual({
      ok: true,
      value: {
        mode: 'plan',
        token: undefined,
        outputRepository: 'versionflow/action',
        sourceDirectory: 'source',
        packageDirectory: 'packages/action',
      },
    });
  });

  it('keeps the token and the directories that are set', () => {
    expect(
      parseReleaseInputs({
        mode: 'apply',
        token: 't',
        'output-repository': 'versionflow/action',
        'source-directory': 'src-checkout',
        'package-directory': 'pkgs/action',
      }),
    ).toEqual({
      ok: true,
      value: {
        mode: 'apply',
        token: 't',
        outputRepository: 'versionflow/action',
        sourceDirectory: 'src-checkout',
        packageDirectory: 'pkgs/action',
      },
    });
  });

  it('lists the problems of mode and output-repository in that order', () => {
    expect(
      parseReleaseInputs({
        mode: 'push',
        token: '',
        'output-repository': 'action',
        'source-directory': '',
        'package-directory': '',
      }),
    ).toEqual({
      ok: false,
      problems: [
        '`mode` must be `plan` or `apply`, got "push".',
        '`output-repository` must be `<owner>/<name>`, got "action".',
      ],
    });
  });

  it('requires a token in apply mode', () => {
    expect(
      parseReleaseInputs({
        mode: 'apply',
        token: '',
        'output-repository': 'versionflow/action',
        'source-directory': '',
        'package-directory': '',
      }),
    ).toEqual({ ok: false, problems: ['`token` is empty.'] });
  });
});
