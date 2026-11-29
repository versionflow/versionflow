import { describe, expect, test } from 'vitest';

import type { VersionflowConfig } from '@versionflow/config';
import { validateBranchForFlows } from '../validate-branch-for-flows.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';

/** Chalk styling is stripped so regex assertions can target plain text. */
function getProblemMessage(result: { message: string } | undefined): string {
  return stripAnsi(result?.message ?? '');
}

const STABLE_FLOW_CONFIG: VersionflowConfig = {
  releaseFlows: {
    stable: {
      type: 'stable',
      releaseBranch: 'main',
      include: ['pkg-a'],
    },
  },
};

const PRERELEASE_FLOW_CONFIG: VersionflowConfig = {
  releaseFlows: {
    'npm-next': {
      type: 'prerelease',
      stableReleaseBranch: 'develop',
      prereleaseStages: {
        next: { tag: 'next', releaseBranch: 'next' },
        beta: { tag: 'beta', releaseBranch: 'beta' },
      },
      include: ['pkg-a'],
    },
  },
};

const MIXED_CONFIG: VersionflowConfig = {
  releaseFlows: {
    ...PRERELEASE_FLOW_CONFIG.releaseFlows,
    ...STABLE_FLOW_CONFIG.releaseFlows,
  },
};

describe('validateBranchForFlows', () => {
  describe('stable flows', () => {
    test('returns undefined when current branch matches releaseBranch', () => {
      expect(
        validateBranchForFlows(
          'main',
          ['stable'],
          STABLE_FLOW_CONFIG,
          'version',
        ),
      ).toBeUndefined();
    });

    test('returns a problem when current branch does not match releaseBranch', () => {
      const result = validateBranchForFlows(
        'develop',
        ['stable'],
        STABLE_FLOW_CONFIG,
        'version',
      );
      expect(getProblemMessage(result)).toMatch(
        /Cannot run "version" command from branch "develop"/,
      );
    });

    test('error message should include flow name and allowed branch', () => {
      const result = validateBranchForFlows(
        'develop',
        ['stable'],
        STABLE_FLOW_CONFIG,
        'version',
      );
      expect(getProblemMessage(result)).toMatch(
        /Flow "stable": allowed branch\(es\): main/,
      );
    });
  });

  describe('prerelease flows', () => {
    test('returns undefined when current branch matches stableReleaseBranch', () => {
      // 'develop' is the stableReleaseBranch and is also a valid branch for versioning
      expect(
        validateBranchForFlows(
          'develop',
          ['npm-next'],
          PRERELEASE_FLOW_CONFIG,
          'version',
        ),
      ).toBeUndefined();
    });

    test('returns undefined when current branch matches a stage branch', () => {
      expect(
        validateBranchForFlows(
          'next',
          ['npm-next'],
          PRERELEASE_FLOW_CONFIG,
          'version',
        ),
      ).toBeUndefined();
    });

    test('returns undefined when current branch matches another stage branch', () => {
      expect(
        validateBranchForFlows(
          'beta',
          ['npm-next'],
          PRERELEASE_FLOW_CONFIG,
          'version',
        ),
      ).toBeUndefined();
    });

    test('returns a problem when current branch does not match any allowed branch', () => {
      const result = validateBranchForFlows(
        'main',
        ['npm-next'],
        PRERELEASE_FLOW_CONFIG,
        'version',
      );
      expect(getProblemMessage(result)).toMatch(
        /Cannot run "version" command from branch "main"/,
      );
    });

    test('error message should list all allowed branches for prerelease flow', () => {
      const result = validateBranchForFlows(
        'main',
        ['npm-next'],
        PRERELEASE_FLOW_CONFIG,
        'version',
      );
      expect(getProblemMessage(result)).toContain(
        'Flow "npm-next": allowed branch(es): develop, next, beta',
      );
    });
  });

  describe('multiple flows', () => {
    test('returns undefined when current branch is valid for all flows', () => {
      const config: VersionflowConfig = {
        releaseFlows: {
          stable: { type: 'stable', releaseBranch: 'main', include: ['pkg-a'] },
          'npm-next': {
            type: 'prerelease',
            stableReleaseBranch: 'main',
            prereleaseStages: { next: { tag: 'next', releaseBranch: 'next' } },
            include: ['pkg-b'],
          },
        },
      };

      expect(
        validateBranchForFlows(
          'main',
          ['stable', 'npm-next'],
          config,
          'version',
        ),
      ).toBeUndefined();
    });

    test('returns a problem when current branch does not match all flows', () => {
      const result = validateBranchForFlows(
        'next',
        ['stable', 'npm-next'],
        MIXED_CONFIG,
        'version',
      );
      expect(getProblemMessage(result)).toMatch(
        /Cannot run "version" command from branch "next"/,
      );
    });

    test('error message should list invalid flows', () => {
      const result = validateBranchForFlows(
        'next',
        ['stable', 'npm-next'],
        MIXED_CONFIG,
        'version',
      );
      expect(getProblemMessage(result)).toMatch(
        /Flow "stable": allowed branch\(es\): main/,
      );
    });

    test('returns undefined when selecting only the prerelease flow with matching branch', () => {
      expect(
        validateBranchForFlows('next', ['npm-next'], MIXED_CONFIG, 'version'),
      ).toBeUndefined();
    });
  });

  describe('error handling', () => {
    test('should throw error for non-existent flow', () => {
      expect(() => {
        validateBranchForFlows(
          'main',
          ['nonexistent'],
          STABLE_FLOW_CONFIG,
          'version',
        );
      }).toThrow(/Flow "nonexistent" not found in config/);
    });

    test('should handle empty flows array gracefully', () => {
      expect(
        validateBranchForFlows('main', [], STABLE_FLOW_CONFIG, 'version'),
      ).toBeUndefined();
    });
  });

  describe('error message formatting', () => {
    test('should include helpful instruction in error message', () => {
      const result = validateBranchForFlows(
        'develop',
        ['stable'],
        STABLE_FLOW_CONFIG,
        'version',
      );
      expect(getProblemMessage(result)).toMatch(
        /Please switch to a valid branch for the selected flow\(s\) and retry/,
      );
    });

    test('should name the flag when the branch came from an option', () => {
      const result = validateBranchForFlows(
        'develop',
        ['stable'],
        STABLE_FLOW_CONFIG,
        'status',
        '--branch',
      );
      expect(getProblemMessage(result)).toMatch(
        /given by --branch\.[\s\S]*Pass a valid branch for the selected flow\(s\) to --branch and retry\./,
      );
    });

    test('should format multiple invalid flows clearly', () => {
      // 'feature/foo' is invalid for both stable (needs 'main') and npm-next (needs 'develop', 'next', or 'beta')
      const result = validateBranchForFlows(
        'feature/foo',
        ['stable', 'npm-next'],
        MIXED_CONFIG,
        'version',
      );
      expect(getProblemMessage(result)).toMatch(
        /Flow "stable".*Flow "npm-next"/s,
      );
    });
  });

  describe('command name', () => {
    test('names the command that was actually run when called from publish', () => {
      const result = validateBranchForFlows(
        'develop',
        ['stable'],
        STABLE_FLOW_CONFIG,
        'publish',
      );
      expect(getProblemMessage(result)).toMatch(
        /Cannot run "publish" command from branch "develop"/,
      );
    });
  });
});
