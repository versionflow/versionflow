import { describe, expect, test } from 'vitest';

import type {
  ChangesetReleasePlan,
  ReleasePlan,
} from '../../../shared/types/release.js';

import type { VersionflowConfig } from '@versionflow/config';
import { formatReleasePlanSummary } from '../format-release-plan-summary.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';
import path from 'node:path';

const CHANGESET_PATH = path.join(
  process.cwd(),
  '.versionflow',
  'stable',
  'tidy-pugs-shave.md',
);

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    stable: { type: 'stable', releaseBranch: 'main', include: ['pkg-a'] },
  },
};

const RELEASE_PLAN: ReleasePlan = {
  packagesToRelease: {
    'pkg-a': {
      oldVersion: '1.0.0',
      newVersion: '1.1.0',
      pkgJsonAbsolutePath: '/x/package.json',
      changelogAbsolutePath: '/x/CHANGELOG.md',
      releaseMessagesPerCategory: {},
    },
  },
  versionSpecifiersToUpdate: {},
  changesetPathsToRemove: [CHANGESET_PATH],
  updatedFlowStates: {},
};

const STABLE_FLOW_PLAN = {
  releaseStage: 'stable',
  changesets: [
    {
      bumpType: 'minor' as const,
      packages: ['pkg-a'],
      message: 'Fix the thing',
      absoluteFilePath: CHANGESET_PATH,
    },
  ],
};

const CHANGESETS_RELEASE_PLAN: ChangesetReleasePlan = {
  stable: STABLE_FLOW_PLAN,
};

describe('formatReleasePlanSummary', () => {
  test('renders the version bump for each released package', () => {
    const lines = stripAnsi(
      formatReleasePlanSummary(RELEASE_PLAN, CHANGESETS_RELEASE_PLAN, CONFIG),
    ).split('\n');

    expect(lines[0]).toContain('stable');
    expect(lines[1]).toBe('  Packages');
    expect(lines[2]).toBe('    pkg-a  1.0.0 → 1.1.0');
  });

  test('renders changesets by name only, since the flow supplies the directory', () => {
    const output = stripAnsi(
      formatReleasePlanSummary(RELEASE_PLAN, CHANGESETS_RELEASE_PLAN, CONFIG),
    );

    expect(output).toContain('    Fix the thing  tidy-pugs-shave.md');
    expect(output).not.toContain(path.join('.versionflow', 'stable'));
  });

  test('labels a prerelease flow with its tag', () => {
    const prereleasePlan: ChangesetReleasePlan = {
      stable: { ...STABLE_FLOW_PLAN, prereleaseTag: 'next' },
    };

    const output = stripAnsi(
      formatReleasePlanSummary(RELEASE_PLAN, prereleasePlan, CONFIG),
    );

    expect(output.split('\n')[0]).toContain('(prerelease: next)');
  });

  test('marks changesets that are excluded from the changelog', () => {
    const excludedPath = path.join(
      process.cwd(),
      '.versionflow',
      'stable',
      'brisk-moths-wave.md',
    );

    const planWithExcluded: ChangesetReleasePlan = {
      stable: {
        ...STABLE_FLOW_PLAN,
        changesets: [
          ...STABLE_FLOW_PLAN.changesets,
          {
            excludeFromChangelog: true,
            packages: ['pkg-a'],
            message: 'Bump eslint to v10',
            absoluteFilePath: excludedPath,
          },
        ],
      },
    };

    const output = stripAnsi(
      formatReleasePlanSummary(RELEASE_PLAN, planWithExcluded, CONFIG),
    );

    expect(output).toContain('brisk-moths-wave.md (no release)');
    expect(output).not.toContain('tidy-pugs-shave.md (no release)');
  });
});
