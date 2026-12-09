import { describe, expect, it } from 'vitest';
import { parseReleasePrInputs } from '../parse-release-pr-inputs.js';

const ON_MAIN = { refName: 'main', refType: 'branch' };
const SHA = '0123456789abcdef0123456789abcdef01234567';

describe('parseReleasePrInputs', () => {
  it('fills every default for inputs that are empty', () => {
    expect(
      parseReleasePrInputs(
        {
          token: 't',
          'base-branch': '',
          branch: '',
          flows: '',
          freeze: '',
          draft: '',
          cut: '',
          cli: '',
          title: '',
          'commit-message': '',
          'body-header': '',
          'body-footer': '',
          labels: '',
        },
        ON_MAIN,
      ),
    ).toEqual({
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
          cut: SHA,
          cli: 'pnpm versionflow',
          title: 'Ship it',
          'commit-message': 'chore: ship',
          'body-header': 'Top',
          'body-footer': 'Bottom',
          labels: 'release, bot',
        },
        ON_MAIN,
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
        cut: SHA,
        cli: 'pnpm versionflow',
        title: 'Ship it',
        commitMessage: 'chore: ship',
        bodyHeader: 'Top',
        bodyFooter: 'Bottom',
        labels: ['release', 'bot'],
      },
    });
  });

  it('names the title after a given base branch', () => {
    expect(
      parseReleasePrInputs({ token: 't', 'base-branch': 'next' }, ON_MAIN),
    ).toMatchObject({
      value: { title: 'Release next', commitMessage: 'Release next' },
    });
  });

  it('defaults the commit message to a custom title', () => {
    expect(
      parseReleasePrInputs({ token: 't', title: 'Ship it' }, ON_MAIN),
    ).toMatchObject({ value: { commitMessage: 'Ship it' } });
  });

  it('reads an upper-case cut as lower case', () => {
    expect(
      parseReleasePrInputs(
        { token: 't', freeze: 'true', cut: SHA.toUpperCase() },
        ON_MAIN,
      ),
    ).toMatchObject({ ok: true, value: { cut: SHA } });
  });

  it.each([{ freeze: '' }, { freeze: 'false' }])(
    'requires freeze for a cut (%j)',
    (freeze) => {
      expect(
        parseReleasePrInputs({ token: 't', cut: SHA, ...freeze }, ON_MAIN),
      ).toEqual({ ok: false, problems: ['`cut` requires `freeze: true`.'] });
    },
  );

  it.each(['abc', `${SHA}0`, `x${SHA.slice(1)}`, ` ${SHA}`])(
    'rejects the cut %j',
    (cut) => {
      expect(
        parseReleasePrInputs({ token: 't', freeze: 'true', cut }, ON_MAIN),
      ).toEqual({
        ok: false,
        problems: [
          `\`cut\` must be a full 40-character commit sha, got ${JSON.stringify(cut)}.`,
        ],
      });
    },
  );

  it.each(['a\nb', 'a\rb'])('rejects the title %j', (title) => {
    expect(parseReleasePrInputs({ token: 't', title }, ON_MAIN)).toEqual({
      ok: false,
      problems: ['`title` must be a single line.'],
    });
  });

  it('rejects an invalid draft', () => {
    expect(parseReleasePrInputs({ token: 't', draft: 'no' }, ON_MAIN)).toEqual({
      ok: false,
      problems: ['`draft` must be `true` or `false`, got "no".'],
    });
  });

  it('reports a problem of the shared inputs alone', () => {
    expect(parseReleasePrInputs({ token: '' }, ON_MAIN)).toEqual({
      ok: false,
      problems: ['`token` is empty.'],
    });
  });

  it('reports every problem at once', () => {
    expect(
      parseReleasePrInputs(
        {
          token: '',
          freeze: 'maybe',
          draft: 'nope',
          cut: 'abc\n::notice::x',
          title: 'a\nb',
        },
        { refName: 'v1.0.0', refType: 'tag' },
      ),
    ).toEqual({
      ok: false,
      problems: [
        '`token` is empty.',
        '`base-branch` must be set when the run is not on a branch.',
        '`freeze` must be `true` or `false`, got "maybe".',
        '`draft` must be `true` or `false`, got "nope".',
        '`cut` must be a full 40-character commit sha, got "abc\\n::notice::x".',
        '`cut` requires `freeze: true`.',
        '`title` must be a single line.',
      ],
    });
  });
});
