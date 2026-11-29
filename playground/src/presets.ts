import type { FixtureSpec } from '@versionflow/test-fixtures/fixture';

/**
 * Change presets every preset ships, so `./vf changeset` offers a real menu
 * instead of an empty one. Deliberately small and generic — the point is to
 * show what the choice looks like, not to model anyone's taxonomy.
 */
const CHANGE_PRESETS: FixtureSpec['changePresets'] = {
  feature: {
    description: 'A backwards compatible feature',
    bumpType: 'minor',
    changelogCategoryLabel: 'Features',
  },
  fix: {
    description: 'A backwards compatible fix',
    bumpType: 'patch',
    changelogCategoryLabel: 'Fixes',
  },
  breaking: {
    description: 'A breaking change',
    bumpType: 'major',
    changelogCategoryLabel: 'Breaking changes',
  },
  internal: {
    description: "An internal change that doesn't warrant a release",
    excludeFromChangelog: true,
  },
};

/**
 * Named fixture shapes the playground can build.
 *
 * Presets ship a config, so `versionflow version` works in a playground built
 * from one — unlike a `--from` fixture, which deliberately leaves
 * `.versionflow/` absent so the user runs `init` themselves.
 *
 * Package names are literal and readable (`@vf/app`, not the `@vf-<random>/app`
 * the e2e suite generates): a playground is one directory a person reads,
 * not a fixture racing others for names on a shared registry.
 */
export const PRESETS: Record<string, FixtureSpec> = {
  simple: {
    packages: {
      '@vf/app': {
        version: '1.0.0',
        dir: 'packages/app',
        deps: { '@vf/ui': '^1.0.0' },
      },
      '@vf/ui': { version: '1.0.0', dir: 'packages/ui' },
    },
    flows: {
      stable: {
        type: 'stable',
        include: ['@vf/app', '@vf/ui'],
        releaseBranch: 'main',
      },
    },
    changesets: {
      stable: [
        {
          bumpType: 'minor',
          packages: ['@vf/ui'],
          changelogCategoryLabel: 'Features',
          body: 'a pending change to try `version` on',
        },
      ],
    },
    changePresets: CHANGE_PRESETS,
    branch: 'main',
    useLiteralPackageNames: true,
  },

  prerelease: {
    packages: {
      '@vf/widget': { version: '1.0.0', dir: 'packages/widget' },
    },
    flows: {
      main: {
        type: 'prerelease',
        include: ['@vf/widget'],
        stableReleaseBranch: 'main',
        prereleaseStages: {
          next: { tag: 'next', releaseBranch: 'release/next' },
        },
      },
    },
    changesets: {
      main: [
        {
          bumpType: 'minor',
          packages: ['@vf/widget'],
          changelogCategoryLabel: 'Features',
          body: 'a pending change to try the next stage on',
        },
      ],
    },
    changePresets: CHANGE_PRESETS,
    branch: 'main',
    useLiteralPackageNames: true,
  },

  'three-flows': {
    packages: {
      '@vf/lib': { version: '1.0.0', dir: 'packages/lib' },
      '@vf/service': {
        version: '1.0.0',
        dir: 'services/api',
        private: true,
      },
      '@vf/widget': { version: '1.0.0', dir: 'packages/widget' },
    },
    flows: {
      npm: { type: 'stable', include: ['@vf/lib'], releaseBranch: 'main' },
      aws: { type: 'stable', include: ['@vf/service'], releaseBranch: 'main' },
      next: {
        type: 'prerelease',
        include: ['@vf/widget'],
        stableReleaseBranch: 'main',
        prereleaseStages: {
          next: { tag: 'next', releaseBranch: 'release/next' },
        },
      },
    },
    changesets: {
      npm: [
        {
          bumpType: 'minor',
          packages: ['@vf/lib'],
          changelogCategoryLabel: 'Features',
          body: 'a published package changes',
        },
      ],
      aws: [
        {
          bumpType: 'patch',
          packages: ['@vf/service'],
          changelogCategoryLabel: 'Fixes',
          body: 'a private, never-published package changes',
        },
      ],
    },
    changePresets: CHANGE_PRESETS,
    branch: 'main',
    useLiteralPackageNames: true,
  },
};

export const PRESET_NAMES = Object.keys(PRESETS).sort();
