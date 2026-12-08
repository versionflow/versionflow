import { describe, expect, it } from 'vitest';
import { parseReleasePrInputs } from '../parse-release-pr-inputs.js';

describe('parseReleasePrInputs', () => {
  it('fills every default from the branch the run is on', () => {
    expect(parseReleasePrInputs({ token: 't' }, { refName: 'main' })).toEqual({
      ok: true,
      value: {
        token: 't',
        baseBranch: 'main',
        branch: 'versionflow-release/main',
        flows: undefined,
        freeze: false,
        draft: false,
        cut: undefined,
        cli: 'npx --no-install versionflow',
        title: 'Release main',
        commitMessage: 'Release main',
        bodyHeader: undefined,
        bodyFooter: undefined,
        labels: [],
      },
    });
  });

  it('keeps every given value', () => {
    expect(
      parseReleasePrInputs(
        {
          token: 't',
          'base-branch': 'next',
          branch: 'release/next',
          flows: 'a',
          freeze: 'true',
          draft: 'true',
          cut: '0123456789abcdef0123456789abcdef01234567',
          cli: 'pnpm versionflow',
          title: 'Ship it',
          'commit-message': 'chore: ship',
          'body-header': 'Top',
          'body-footer': 'Bottom',
          labels: 'release',
        },
        { refName: 'main' },
      ),
    ).toEqual({
      ok: true,
      value: {
        token: 't',
        baseBranch: 'next',
        branch: 'release/next',
        flows: ['a'],
        freeze: true,
        draft: true,
        cut: '0123456789abcdef0123456789abcdef01234567',
        cli: 'pnpm versionflow',
        title: 'Ship it',
        commitMessage: 'chore: ship',
        bodyHeader: 'Top',
        bodyFooter: 'Bottom',
        labels: ['release'],
      },
    });
  });

  it('reports every problem at once', () => {
    expect(
      parseReleasePrInputs(
        { token: '', freeze: 'maybe', cut: 'abc', title: 'a\nb' },
        { refName: 'main' },
      ),
    ).toEqual({
      ok: false,
      problems: [
        '`token` is empty.',
        '`freeze` must be `true` or `false`, got "maybe".',
        '`cut` must be a full 40-character commit sha, got "abc".',
        '`cut` requires `freeze: true`.',
        '`title` must be a single line.',
      ],
    });
  });

  it('defaults the commit message to a custom title', () => {
    expect(
      parseReleasePrInputs(
        { token: 't', title: 'Ship it' },
        { refName: 'main' },
      ),
    ).toMatchObject({ value: { commitMessage: 'Ship it' } });
  });

  it('splits flows on commas and trims them', () => {
    expect(
      parseReleasePrInputs(
        { token: 't', flows: ' a , b ' },
        { refName: 'main' },
      ),
    ).toMatchObject({ value: { flows: ['a', 'b'] } });
  });

  it('treats a flows list without names as unset', () => {
    expect(
      parseReleasePrInputs({ token: 't', flows: ' , ' }, { refName: 'main' }),
    ).toMatchObject({ value: { flows: undefined } });
  });

  it('splits labels on commas', () => {
    expect(
      parseReleasePrInputs(
        { token: 't', labels: 'release, bot' },
        { refName: 'main' },
      ),
    ).toMatchObject({ value: { labels: ['release', 'bot'] } });
  });

  it('rejects a branch equal to the base branch', () => {
    expect(
      parseReleasePrInputs({ token: 't', branch: 'main' }, { refName: 'main' }),
    ).toEqual({
      ok: false,
      problems: ['`branch` must differ from `base-branch`.'],
    });
  });

  it('accepts booleans in any letter case', () => {
    expect(
      parseReleasePrInputs(
        { token: 't', freeze: 'TRUE', draft: 'False' },
        { refName: 'main' },
      ),
    ).toMatchObject({ value: { freeze: true, draft: false } });
  });
});
