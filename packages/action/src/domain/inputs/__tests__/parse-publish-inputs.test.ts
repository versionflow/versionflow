import { describe, expect, it } from 'vitest';
import { parsePublishInputs } from '../parse-publish-inputs.js';

const ON_MAIN = {
  refName: 'main',
  refType: 'branch',
  pullRequestBase: undefined,
};

describe('parsePublishInputs', () => {
  it('fills every default for inputs that are empty', () => {
    expect(
      parsePublishInputs(
        {
          token: 't',
          'base-branch': '',
          branch: '',
          flows: '',
          cli: '',
          'publish-from': '',
          'push-tags': '',
        },
        { refName: 'feature', refType: 'branch', pullRequestBase: 'main' },
      ),
    ).toEqual({
      ok: true,
      value: {
        token: 't',
        baseBranch: 'main',
        branch: 'versionflow-release/main',
        flows: undefined,
        cli: 'npx --no-install versionflow',
        publishFrom: 'merge-commit',
        pushTags: true,
      },
    });
  });

  it('keeps every given value', () => {
    expect(
      parsePublishInputs(
        {
          token: 't',
          'base-branch': 'next',
          branch: 'release/next',
          flows: 'a, b',
          cli: 'pnpm versionflow',
          'publish-from': 'release-commit',
          'push-tags': 'false',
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
        publishFrom: 'release-commit',
        pushTags: false,
      },
    });
  });

  it('rejects an unknown publish-from', () => {
    expect(
      parsePublishInputs({ token: 't', 'publish-from': 'head\n::x' }, ON_MAIN),
    ).toEqual({
      ok: false,
      problems: [
        '`publish-from` must be `merge-commit` or `release-commit`, got "head\\n::x".',
      ],
    });
  });

  it('reports a problem of the shared inputs alone', () => {
    expect(parsePublishInputs({ token: '' }, ON_MAIN)).toEqual({
      ok: false,
      problems: ['`token` is empty.'],
    });
  });

  it('reports every problem at once', () => {
    expect(
      parsePublishInputs(
        { branch: 'main', 'publish-from': 'head', 'push-tags': 'yes' },
        ON_MAIN,
      ),
    ).toEqual({
      ok: false,
      problems: [
        '`token` is empty.',
        '`branch` must differ from `base-branch`.',
        '`publish-from` must be `merge-commit` or `release-commit`, got "head".',
        '`push-tags` must be `true` or `false`, got "yes".',
      ],
    });
  });
});
