import { describe, expect, it } from 'vitest';
import { parsePublishInputs } from '../parse-publish-inputs.js';

describe('parsePublishInputs', () => {
  it('defaults to the merge commit and the pull request base', () => {
    expect(
      parsePublishInputs(
        { token: 't' },
        { refName: 'feature', pullRequestBase: 'main' },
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

  it('falls back to the branch the run is on without a pull request', () => {
    expect(
      parsePublishInputs(
        { token: 't' },
        { refName: 'main', pullRequestBase: undefined },
      ),
    ).toMatchObject({ value: { baseBranch: 'main' } });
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
        { refName: 'main', pullRequestBase: 'main' },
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
      parsePublishInputs(
        { token: 't', 'publish-from': 'head' },
        { refName: 'main', pullRequestBase: undefined },
      ),
    ).toEqual({
      ok: false,
      problems: [
        '`publish-from` must be `merge-commit` or `release-commit`, got "head".',
      ],
    });
  });

  it('reports every problem at once', () => {
    expect(
      parsePublishInputs(
        { branch: 'main', 'push-tags': 'yes' },
        { refName: 'main', pullRequestBase: undefined },
      ),
    ).toEqual({
      ok: false,
      problems: [
        '`token` is empty.',
        '`branch` must differ from `base-branch`.',
        '`push-tags` must be `true` or `false`, got "yes".',
      ],
    });
  });
});
