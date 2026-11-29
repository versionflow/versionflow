export const MINIMUM_VALID_CONFIG = {
  releaseFlows: {
    next: {
      type: 'prerelease',
      stableReleaseBranch: 'main',
      prereleaseStages: {
        next: { tag: 'next', releaseBranch: 'next' },
      },

      include: ['some-package'],
    },
  },
};
