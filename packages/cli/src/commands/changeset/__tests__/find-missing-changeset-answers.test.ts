import { describe, expect, test } from 'vitest';

import { findMissingChangesetAnswers } from '../find-missing-changeset-answers.js';

const ANY_DETAILS =
  'One of --preset, --bump with --label, or --exclude-from-changelog is required when not running interactively';

describe('findMissingChangesetAnswers', () => {
  test('reports every question when nothing was answered', () => {
    expect(findMissingChangesetAnswers({})).toEqual([
      '--packages is required when not running interactively',
      ANY_DETAILS,
      '--message is required when not running interactively',
    ]);
  });

  test('reports nothing when every question was answered', () => {
    expect(
      findMissingChangesetAnswers({
        packages: ['app'],
        message: 'Fix',
        changeDetails: { excludeFromChangelog: true },
      }),
    ).toEqual([]);
  });

  test('asks for --label when only --bump was given', () => {
    expect(
      findMissingChangesetAnswers({
        packages: ['app'],
        message: 'Fix',
        partialChangeDetails: { bumpType: 'patch' },
      }),
    ).toEqual(['--label is required when not running interactively']);
  });

  test('asks for --bump when only --label was given', () => {
    expect(
      findMissingChangesetAnswers({
        packages: ['app'],
        message: 'Fix',
        partialChangeDetails: { changelogCategoryLabel: 'Fixes' },
      }),
    ).toEqual(['--bump is required when not running interactively']);
  });
});
