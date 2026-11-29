export const EXTENSIVE_CONFIG = {
  changePresets: {
    chore: {
      // required
      description:
        'Internal change or dependency update that does not affect end-users.',
      // optional; when true the preset produces no version bump, so neither
      // "bumpType" nor "changelogCategoryLabel" may be set
      excludeFromChangelog: true,
    },
    feature: {
      description: 'Backwards-compatible feature',
      bumpType: 'minor',
      // required unless excludeFromChangelog is true, in which case it must be omitted
      changelogCategoryLabel: 'Features',
    },
    fix: {
      description: 'Backwards-compatible fix',
      bumpType: 'patch',
      changelogCategoryLabel: 'Fixes',
    },
    security: {
      description: 'Vulnerability fix',
      bumpType: 'patch',
      changelogCategoryLabel: 'Vulnerability fixes',
    },
    breakingChange: {
      description:
        'A breaking change. Warning: results into a major version bump!',
      bumpType: 'major',
      changelogCategoryLabel: 'Breaking Changes',
    },
  },

  releaseFlows: {
    'npm-next': {
      // required
      type: 'prerelease',
      stableReleaseBranch: 'main',
      // Main release stage is implicit and is always stable with a tag "latest"
      prereleaseStages: {
        next: {
          // All required
          tag: 'next',
          releaseBranch: 'next',
        },
      },
      sameVersionPackages: [['pkg-a', 'pkg-b', 'pkg-e']],
      include: ['pkg-a', 'pkg-b', 'pkg-c', 'pkg-d', 'pkg-e'],
      // optional; defaults to true
      gitTags: true,
    },
    'npm-stable': {
      type: 'stable',
      releaseBranch: 'main',
      // optional; the dist-tag publish uses for this flow, "latest" by default
      distTag: 'latest',
      include: ['stable-pkg-a', 'stable-pkg-b', 'stable-pkg-c'],
    },
    desktop: {
      type: 'stable',
      releaseBranch: 'main',
      include: ['desktop-app'],
      gitTags: false,
    },
    cloud: {
      type: 'stable',
      releaseBranch: 'main',
      include: ['cloud-app-a', 'cloud-app-b'],
    },
  },
};
