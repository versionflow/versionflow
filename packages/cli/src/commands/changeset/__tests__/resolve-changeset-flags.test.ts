import { describe, expect, test } from 'vitest';

import type { VersionflowConfig } from '@versionflow/config';
import { resolveChangesetFlags } from '../resolve-changeset-flags.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    product: { type: 'stable', releaseBranch: 'main', include: ['app', 'ui'] },
    website: { type: 'stable', releaseBranch: 'main', include: ['docs'] },
  },
  changePresets: {
    fix: {
      description: 'A bug fix',
      bumpType: 'patch',
      changelogCategoryLabel: 'Fixes',
    },
    chore: { description: 'Internal', excludeFromChangelog: true },
  },
};

const WORKSPACE = ['app', 'ui', 'docs', 'tool'];

function problemsOf(result: ReturnType<typeof resolveChangesetFlags>) {
  return 'problems' in result ? result.problems.map(stripAnsi) : [];
}

function answersOf(result: ReturnType<typeof resolveChangesetFlags>) {
  if ('problems' in result) {
    throw new Error(`unexpected problems: ${result.problems.join('; ')}`);
  }
  return result.answers;
}

describe('resolveChangesetFlags', () => {
  test('no flags answer nothing', () => {
    expect(answersOf(resolveChangesetFlags({}, CONFIG, WORKSPACE))).toEqual({});
  });

  describe('--packages', () => {
    test('trims names, drops empty entries and duplicates', () => {
      const answers = answersOf(
        resolveChangesetFlags(
          { packages: [' app ', ' ui ', 'app', ''] },
          CONFIG,
          WORKSPACE,
        ),
      );

      expect(answers.packages).toEqual(['app', 'ui']);
    });

    test('rejects a value naming no package', () => {
      expect(
        problemsOf(
          resolveChangesetFlags({ packages: ['', ' '] }, CONFIG, WORKSPACE),
        ),
      ).toEqual(['--packages must name at least one package']);
    });

    test('rejects a package outside the workspace', () => {
      expect(
        problemsOf(
          resolveChangesetFlags({ packages: ['ghost'] }, CONFIG, WORKSPACE),
        ),
      ).toEqual([
        'Package "ghost" passed to --packages is not in the workspace',
      ]);
    });

    test('rejects a package in no release flow', () => {
      expect(
        problemsOf(
          resolveChangesetFlags({ packages: ['tool'] }, CONFIG, WORKSPACE),
        ),
      ).toEqual([
        'Package "tool" passed to --packages is not included in any release flow',
      ]);
    });
  });

  describe('--message', () => {
    test('is trimmed', () => {
      expect(
        answersOf(
          resolveChangesetFlags({ message: '  Fix it  ' }, CONFIG, WORKSPACE),
        ).message,
      ).toBe('Fix it');
    });

    test('rejects an empty message', () => {
      expect(
        problemsOf(
          resolveChangesetFlags({ message: '   ' }, CONFIG, WORKSPACE),
        ),
      ).toEqual(['--message must not be empty']);
    });
  });

  describe('change details', () => {
    test('--preset takes both values from the preset', () => {
      expect(
        answersOf(resolveChangesetFlags({ preset: 'fix' }, CONFIG, WORKSPACE))
          .changeDetails,
      ).toEqual({ bumpType: 'patch', changelogCategoryLabel: 'Fixes' });
    });

    test('--preset naming an excluded preset excludes the change', () => {
      expect(
        answersOf(resolveChangesetFlags({ preset: 'chore' }, CONFIG, WORKSPACE))
          .changeDetails,
      ).toEqual({ excludeFromChangelog: true });
    });

    test('--bump with --label settles the details', () => {
      expect(
        answersOf(
          resolveChangesetFlags(
            { bump: 'minor', label: ' Features ' },
            CONFIG,
            WORKSPACE,
          ),
        ).changeDetails,
      ).toEqual({ bumpType: 'minor', changelogCategoryLabel: 'Features' });
    });

    test('--exclude-from-changelog settles the details', () => {
      expect(
        answersOf(
          resolveChangesetFlags(
            { excludeFromChangelog: true },
            CONFIG,
            WORKSPACE,
          ),
        ).changeDetails,
      ).toEqual({ excludeFromChangelog: true });
    });

    test('--bump alone is a partial answer', () => {
      const answers = answersOf(
        resolveChangesetFlags({ bump: 'major' }, CONFIG, WORKSPACE),
      );

      expect(answers.changeDetails).toBeUndefined();
      expect(answers.partialChangeDetails).toEqual({
        bumpType: 'major',
        changelogCategoryLabel: undefined,
      });
    });

    test('--label alone is a partial answer', () => {
      const answers = answersOf(
        resolveChangesetFlags({ label: 'Fixes' }, CONFIG, WORKSPACE),
      );

      expect(answers.changeDetails).toBeUndefined();
      expect(answers.partialChangeDetails).toEqual({
        bumpType: undefined,
        changelogCategoryLabel: 'Fixes',
      });
    });

    test('rejects --preset combined with a manual detail flag', () => {
      expect(
        problemsOf(
          resolveChangesetFlags(
            { preset: 'fix', bump: 'minor' },
            CONFIG,
            WORKSPACE,
          ),
        ),
      ).toEqual([
        '--preset cannot be combined with --bump, --label or --exclude-from-changelog',
      ]);
    });

    test('rejects --exclude-from-changelog combined with --label', () => {
      expect(
        problemsOf(
          resolveChangesetFlags(
            { excludeFromChangelog: true, label: 'Fixes' },
            CONFIG,
            WORKSPACE,
          ),
        ),
      ).toEqual([
        '--exclude-from-changelog cannot be combined with --bump or --label',
      ]);
    });

    test('rejects an unknown bump type', () => {
      expect(
        problemsOf(resolveChangesetFlags({ bump: 'huge' }, CONFIG, WORKSPACE)),
      ).toEqual([
        '--bump must be one of "patch", "minor", "major", got "huge"',
      ]);
    });

    test('rejects an empty label', () => {
      expect(
        problemsOf(
          resolveChangesetFlags(
            { bump: 'patch', label: '  ' },
            CONFIG,
            WORKSPACE,
          ),
        ),
      ).toEqual(['--label must not be empty']);
    });

    test.each(['toString', 'constructor', '__proto__'])(
      'rejects the inherited property %s as a preset',
      (name) => {
        expect(
          problemsOf(
            resolveChangesetFlags({ preset: name }, CONFIG, WORKSPACE),
          ),
        ).toEqual([
          `Change preset "${name}" passed to --preset is not defined in VersionFlow config`,
        ]);
      },
    );

    test('rejects an unknown preset', () => {
      expect(
        problemsOf(
          resolveChangesetFlags({ preset: 'nope' }, CONFIG, WORKSPACE),
        ),
      ).toEqual([
        'Change preset "nope" passed to --preset is not defined in VersionFlow config',
      ]);
    });

    test('rejects any preset when the config defines none', () => {
      const configWithoutPresets: VersionflowConfig = {
        releaseFlows: CONFIG.releaseFlows,
      };

      expect(
        problemsOf(
          resolveChangesetFlags(
            { preset: 'fix' },
            configWithoutPresets,
            WORKSPACE,
          ),
        ),
      ).toEqual([
        'Change preset "fix" passed to --preset is not defined in VersionFlow config',
      ]);
    });
  });

  test('reports every problem at once', () => {
    expect(
      problemsOf(
        resolveChangesetFlags(
          { packages: ['ghost'], message: '', bump: 'huge', label: 'Fixes' },
          CONFIG,
          WORKSPACE,
        ),
      ),
    ).toEqual([
      'Package "ghost" passed to --packages is not in the workspace',
      '--message must not be empty',
      '--bump must be one of "patch", "minor", "major", got "huge"',
    ]);
  });
});
