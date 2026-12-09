import { describe, expect, it } from 'vitest';
import { parseReleaseTarget } from '../parse-release-target.js';

const ON_MAIN = {
  refName: 'main',
  refType: 'branch',
  pullRequestBase: undefined,
};

describe('parseReleaseTarget', () => {
  it('fills every default from the branch the run is on', () => {
    expect(
      parseReleaseTarget(
        { token: 't', 'base-branch': '', branch: '', flows: '', cli: '' },
        ON_MAIN,
      ),
    ).toEqual({
      ok: true,
      value: {
        token: 't',
        baseBranch: 'main',
        branch: 'versionflow-release/main',
        flows: undefined,
        cli: 'npx --no-install versionflow',
      },
    });
  });

  it('keeps every given value', () => {
    expect(
      parseReleaseTarget(
        {
          token: 't',
          'base-branch': 'next',
          branch: 'release/next',
          flows: 'a, b',
          cli: 'pnpm versionflow',
        },
        { refName: 'main', refType: 'branch', pullRequestBase: 'main' },
      ),
    ).toEqual({
      ok: true,
      value: {
        token: 't',
        baseBranch: 'next',
        branch: 'release/next',
        flows: ['a', 'b'],
        cli: 'pnpm versionflow',
      },
    });
  });

  it('prefers the pull request base to the branch the run is on', () => {
    expect(
      parseReleaseTarget(
        { token: 't', 'base-branch': '' },
        { refName: 'feature', refType: 'branch', pullRequestBase: 'main' },
      ),
    ).toMatchObject({
      value: { baseBranch: 'main', branch: 'versionflow-release/main' },
    });
  });

  it('derives the default branch from a given base branch', () => {
    expect(
      parseReleaseTarget({ token: 't', 'base-branch': 'next' }, ON_MAIN),
    ).toMatchObject({ value: { branch: 'versionflow-release/next' } });
  });

  it('treats a flows list without names as unset', () => {
    expect(
      parseReleaseTarget({ token: 't', flows: ' , ' }, ON_MAIN),
    ).toMatchObject({ value: { flows: undefined } });
  });

  it.each([
    { refName: 'v1.0.0', refType: 'tag' },
    { refName: '', refType: '' },
    { refName: '', refType: 'branch' },
  ])(
    'asks for base-branch when the run is not on a branch ($refType "$refName")',
    (ref) => {
      expect(
        parseReleaseTarget(
          { token: 't' },
          { ...ref, pullRequestBase: undefined },
        ),
      ).toEqual({
        ok: false,
        problems: [
          '`base-branch` must be set when the run is not on a branch.',
        ],
      });
    },
  );

  it('takes a given base branch on a run that is not on a branch', () => {
    expect(
      parseReleaseTarget(
        { token: 't', 'base-branch': 'main' },
        { refName: 'v1.0.0', refType: 'tag', pullRequestBase: undefined },
      ),
    ).toMatchObject({ ok: true, value: { baseBranch: 'main' } });
  });

  it('reports only an empty token', () => {
    expect(parseReleaseTarget({ token: '' }, ON_MAIN)).toEqual({
      ok: false,
      problems: ['`token` is empty.'],
    });
  });

  it('reports every problem at once', () => {
    expect(
      parseReleaseTarget(
        { 'base-branch': 'main\n::notice::x', branch: 'r\r\nx' },
        ON_MAIN,
      ),
    ).toEqual({
      ok: false,
      problems: [
        '`token` is empty.',
        '`base-branch` must be a single line.',
        '`branch` must be a single line.',
      ],
    });
  });

  it('rejects a branch equal to the base branch', () => {
    expect(parseReleaseTarget({ token: 't', branch: 'main' }, ON_MAIN)).toEqual(
      {
        ok: false,
        problems: ['`branch` must differ from `base-branch`.'],
      },
    );
  });
});
