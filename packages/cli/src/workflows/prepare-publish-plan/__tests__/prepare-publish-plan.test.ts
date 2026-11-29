import { beforeEach, describe, expect, test, vi } from 'vitest';

import type {
  PackageManagerAdapter,
  PublishedPackageInfo,
} from '../../../shared/types/publish.js';
import type { PackagesState } from '../../../shared/types/packages-state.js';
import type { VersionflowConfig } from '@versionflow/config';
import type { PublishPlan } from '../../../shared/types/publish.js';
import { preparePublishPlan } from '../prepare-publish-plan.js';
import { fakePackageManagerAdapter } from '../../../test-support/fake-package-manager-adapter.js';

/** The plan of an outcome, failing the test on a problem. */
function planOf(
  outcome: Awaited<ReturnType<typeof preparePublishPlan>>,
): PublishPlan {
  if ('problem' in outcome) {
    throw new Error(`unexpected problem: ${outcome.problem.kind}`);
  }
  return outcome.plan;
}

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    stable: {
      type: 'stable',
      releaseBranch: 'main',
      include: ['pkg-a', 'pkg-private'],
    },
    internal: {
      type: 'prerelease',
      stableReleaseBranch: 'stable',
      prereleaseStages: { next: { tag: 'next', releaseBranch: 'main' } },
      include: ['pkg-b'],
    },
  },
};

const PACKAGES_STATE: PackagesState = {
  'pkg-a': {
    packageJson: { name: 'pkg-a', version: '1.2.0' },
    absoluteDirPath: '/repo/pkg-a',
    dependencies: {},
  },
  'pkg-private': {
    packageJson: { name: 'pkg-private', version: '1.0.0', private: true },
    absoluteDirPath: '/repo/pkg-private',
    dependencies: {},
  },
  'pkg-b': {
    packageJson: { name: 'pkg-b', version: '2.0.0-next.1' },
    absoluteDirPath: '/repo/pkg-b',
    dependencies: {},
  },
};

const DEFAULT_REGISTRY = 'https://registry.npmjs.org/';

/** Every adapter's registry lookup; counted per test. */
const getConfiguredRegistryUrl =
  vi.fn<(scope: string | undefined) => Promise<string>>();

function adapterReturning(
  published: Record<string, string[]>,
  distTags: Record<string, Record<string, string>> = {},
): PackageManagerAdapter {
  return fakePackageManagerAdapter({
    getPublishedPackageInfo: vi.fn((pkg: string) =>
      Promise.resolve({
        versions: published[pkg] ?? [],
        distTags: distTags[pkg] ?? {},
      }),
    ),
    getConfiguredRegistryUrl,
  });
}

describe('preparePublishPlan', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getConfiguredRegistryUrl.mockResolvedValue(DEFAULT_REGISTRY);
  });

  test('skips private packages', async () => {
    const plan = planOf(
      await preparePublishPlan(
        CONFIG,
        PACKAGES_STATE,
        ['stable'],
        'main',
        adapterReturning({}),
      ),
    );

    expect(plan.packagesToPublish.map((p) => p.name)).not.toContain(
      'pkg-private',
    );
  });

  test('assigns the latest tag for a stable flow', async () => {
    const plan = planOf(
      await preparePublishPlan(
        CONFIG,
        PACKAGES_STATE,
        ['stable'],
        'main',
        adapterReturning({}),
      ),
    );

    const pkgA = plan.packagesToPublish.find((p) => p.name === 'pkg-a');
    expect(pkgA).toMatchObject({
      flow: 'stable',
      version: '1.2.0',
      tag: 'latest',
      absoluteDirPath: '/repo/pkg-a',
    });
  });

  test("assigns a stable flow's distTag", async () => {
    const distTagConfig: VersionflowConfig = {
      releaseFlows: {
        stable: {
          type: 'stable',
          releaseBranch: 'v1.x',
          distTag: 'v1-lts',
          include: ['pkg-a'],
        },
      },
    };

    const plan = planOf(
      await preparePublishPlan(
        distTagConfig,
        PACKAGES_STATE,
        ['stable'],
        'v1.x',
        adapterReturning({}),
      ),
    );

    expect(
      plan.packagesToPublish.find((p) => p.name === 'pkg-a'),
    ).toMatchObject({ version: '1.2.0', tag: 'v1-lts' });
  });

  test('assigns the stage tag for a prerelease flow on the stage branch', async () => {
    const plan = planOf(
      await preparePublishPlan(
        CONFIG,
        PACKAGES_STATE,
        ['internal'],
        'main',
        adapterReturning({}),
      ),
    );

    expect(
      plan.packagesToPublish.find((p) => p.name === 'pkg-b'),
    ).toMatchObject({ flow: 'internal', version: '2.0.0-next.1', tag: 'next' });
  });

  test('assigns the latest tag for a prerelease flow on its stable release branch', async () => {
    const plan = planOf(
      await preparePublishPlan(
        CONFIG,
        PACKAGES_STATE,
        ['internal'],
        'stable',
        adapterReturning({}),
      ),
    );

    expect(
      plan.packagesToPublish.find((p) => p.name === 'pkg-b'),
    ).toMatchObject({
      flow: 'internal',
      version: '2.0.0-next.1',
      tag: 'latest',
    });
  });

  test('moves already-published versions into alreadyPublished', async () => {
    const plan = planOf(
      await preparePublishPlan(
        CONFIG,
        PACKAGES_STATE,
        ['stable'],
        'main',
        adapterReturning({ 'pkg-a': ['1.0.0', '1.2.0'] }),
      ),
    );

    expect(
      plan.packagesToPublish.find((p) => p.name === 'pkg-a'),
    ).toBeUndefined();
    expect(plan.alreadyPublished).toContainEqual({
      flow: 'stable',
      name: 'pkg-a',
      version: '1.2.0',
    });
  });

  test('records the registry each package will publish to', async () => {
    const adapter = adapterReturning({ 'pkg-b': ['2.0.0-next.1'] });
    getConfiguredRegistryUrl.mockResolvedValue('http://localhost:4873/');

    const plan = planOf(
      await preparePublishPlan(
        CONFIG,
        PACKAGES_STATE,
        ['stable', 'internal'],
        'main',
        adapter,
      ),
    );

    expect(plan.packagesToPublish.map((p) => p.registryUrl)).toEqual([
      'http://localhost:4873/',
    ]);
    expect(getConfiguredRegistryUrl).toHaveBeenCalledWith(undefined);
  });

  test('asks for the registry of the package scope', async () => {
    const scopedConfig: VersionflowConfig = {
      releaseFlows: {
        stable: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['@s/pkg-a'],
        },
      },
    };
    const workspace: PackagesState = {
      '@s/pkg-a': {
        packageJson: { name: '@s/pkg-a', version: '1.2.0' },
        absoluteDirPath: '/repo/pkg-a',
        dependencies: {},
      },
    };
    const adapter = adapterReturning({});

    await preparePublishPlan(
      scopedConfig,
      workspace,
      ['stable'],
      'main',
      adapter,
    );

    expect(getConfiguredRegistryUrl).toHaveBeenCalledWith('@s');
  });

  test('lets a package.json publishConfig registry win over the configured one', async () => {
    const workspace: PackagesState = {
      ...PACKAGES_STATE,
      'pkg-a': {
        packageJson: {
          name: 'pkg-a',
          version: '1.2.0',
          publishConfig: { registry: 'https://npm.pkg.github.com/' },
        },
        absoluteDirPath: '/repo/pkg-a',
        dependencies: {},
      },
    };

    const adapter = adapterReturning({});

    const plan = planOf(
      await preparePublishPlan(CONFIG, workspace, ['stable'], 'main', adapter),
    );

    expect(
      plan.packagesToPublish.find((p) => p.name === 'pkg-a')?.registryUrl,
    ).toBe('https://npm.pkg.github.com/');
    expect(getConfiguredRegistryUrl).not.toHaveBeenCalled();
  });

  test('lists the packages to publish that the registry has never seen', async () => {
    const plan = planOf(
      await preparePublishPlan(
        CONFIG,
        PACKAGES_STATE,
        ['stable', 'internal'],
        'main',
        adapterReturning({ 'pkg-a': ['1.1.0'] }),
      ),
    );

    expect(plan.packagesToPublish.map((p) => p.name)).toEqual([
      'pkg-a',
      'pkg-b',
    ]);
    expect(plan.neverPublished).toEqual(['pkg-b']);
  });

  test('ends the registry URL with a slash, as npm prints it', async () => {
    const adapter = adapterReturning({});
    getConfiguredRegistryUrl.mockResolvedValue('http://localhost:4873');

    const plan = planOf(
      await preparePublishPlan(
        CONFIG,
        PACKAGES_STATE,
        ['stable'],
        'main',
        adapter,
      ),
    );

    expect(plan.packagesToPublish.map((p) => p.registryUrl)).toEqual([
      'http://localhost:4873/',
    ]);
  });

  test('asks for each scope once per plan, unscoped packages included', async () => {
    const scopedConfig: VersionflowConfig = {
      releaseFlows: {
        stable: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['@s/a', '@s/b', 'c'],
        },
      },
    };
    const workspace: PackagesState = {
      '@s/a': {
        packageJson: { name: '@s/a', version: '1.0.0' },
        absoluteDirPath: '/repo/a',
        dependencies: {},
      },
      '@s/b': {
        packageJson: { name: '@s/b', version: '1.0.0' },
        absoluteDirPath: '/repo/b',
        dependencies: {},
      },
      c: {
        packageJson: { name: 'c', version: '1.0.0' },
        absoluteDirPath: '/repo/c',
        dependencies: {},
      },
    };
    const adapter = adapterReturning({});

    const plan = planOf(
      await preparePublishPlan(
        scopedConfig,
        workspace,
        ['stable'],
        'main',
        adapter,
      ),
    );

    expect(plan.packagesToPublish.map((p) => p.registryUrl)).toEqual([
      DEFAULT_REGISTRY,
      DEFAULT_REGISTRY,
      DEFAULT_REGISTRY,
    ]);
    expect(getConfiguredRegistryUrl.mock.calls).toEqual([['@s'], [undefined]]);
  });

  describe('latest guard', () => {
    // pkg-b after its prerelease flow's stable release
    const stablePkgB = {
      packageJson: { name: 'pkg-b', version: '2.0.0' },
      absoluteDirPath: '/repo/pkg-b',
      dependencies: {},
    };

    const configWithDistTag = (
      distTag: string | undefined,
    ): VersionflowConfig => ({
      releaseFlows: {
        stable: {
          type: 'stable',
          releaseBranch: 'main',
          distTag,
          include: ['pkg-a'],
        },
        internal: {
          type: 'prerelease',
          stableReleaseBranch: 'main',
          prereleaseStages: {
            next: { tag: 'next', releaseBranch: 'next' },
          },
          include: ['pkg-b'],
        },
      },
    });

    test('returns a problem for latest on a version lower than the registry latest', async () => {
      const outcome = await preparePublishPlan(
        CONFIG,
        PACKAGES_STATE,
        ['stable'],
        'main',
        adapterReturning(
          { 'pkg-a': ['2.0.0'] },
          { 'pkg-a': { latest: '2.0.0' } },
        ),
      );

      expect(outcome).toEqual({
        problem: {
          kind: 'latest-tag-regression',
          regressions: [
            {
              flow: 'stable',
              name: 'pkg-a',
              version: '1.2.0',
              registryLatest: '2.0.0',
            },
          ],
        },
      });
    });

    test('reports every offending package in one error', async () => {
      const guardConfig = configWithDistTag(undefined);
      const workspace: PackagesState = {
        ...PACKAGES_STATE,
        'pkg-b': stablePkgB,
      };

      const outcome = await preparePublishPlan(
        guardConfig,
        workspace,
        ['stable', 'internal'],
        'main',
        adapterReturning(
          {},
          { 'pkg-a': { latest: '3.0.0' }, 'pkg-b': { latest: '3.1.0' } },
        ),
      );

      expect(outcome).toEqual({
        problem: {
          kind: 'latest-tag-regression',
          regressions: [
            {
              flow: 'stable',
              name: 'pkg-a',
              version: '1.2.0',
              registryLatest: '3.0.0',
            },
            {
              flow: 'internal',
              name: 'pkg-b',
              version: '2.0.0',
              registryLatest: '3.1.0',
            },
          ],
        },
      });
    });

    test('allows a version higher than the registry latest', async () => {
      const plan = planOf(
        await preparePublishPlan(
          CONFIG,
          PACKAGES_STATE,
          ['stable'],
          'main',
          adapterReturning(
            { 'pkg-a': ['1.1.0'] },
            { 'pkg-a': { latest: '1.1.0' } },
          ),
        ),
      );

      expect(plan.packagesToPublish.map((p) => p.name)).toEqual(['pkg-a']);
    });

    test('does not guard a package with no latest on the registry', async () => {
      const plan = planOf(
        await preparePublishPlan(
          CONFIG,
          PACKAGES_STATE,
          ['stable'],
          'main',
          adapterReturning(
            { 'pkg-a': ['3.0.0-next.0'] },
            { 'pkg-a': { next: '3.0.0-next.0' } },
          ),
        ),
      );

      expect(plan.packagesToPublish.map((p) => p.name)).toEqual(['pkg-a']);
    });

    test('never guards a flow publishing under another dist-tag', async () => {
      const guardConfig = configWithDistTag('v1-lts');

      const plan = planOf(
        await preparePublishPlan(
          guardConfig,
          PACKAGES_STATE,
          ['stable'],
          'main',
          adapterReturning(
            { 'pkg-a': ['2.0.0'] },
            { 'pkg-a': { latest: '2.0.0' } },
          ),
        ),
      );

      expect(plan.packagesToPublish).toMatchObject([
        { name: 'pkg-a', version: '1.2.0', tag: 'v1-lts' },
      ]);
    });

    test('never guards a prerelease stage tag', async () => {
      const guardConfig = configWithDistTag(undefined);

      const plan = planOf(
        await preparePublishPlan(
          guardConfig,
          PACKAGES_STATE,
          ['internal'],
          'next',
          adapterReturning({}, { 'pkg-b': { latest: '3.0.0' } }),
        ),
      );

      expect(plan.packagesToPublish).toMatchObject([
        { name: 'pkg-b', tag: 'next' },
      ]);
    });

    test("guards a prerelease flow's stable release", async () => {
      const guardConfig = configWithDistTag(undefined);
      const workspace: PackagesState = {
        ...PACKAGES_STATE,
        'pkg-b': stablePkgB,
      };

      const outcome = await preparePublishPlan(
        guardConfig,
        workspace,
        ['internal'],
        'main',
        adapterReturning({}, { 'pkg-b': { latest: '2.1.0' } }),
      );

      expect(outcome).toEqual({
        problem: {
          kind: 'latest-tag-regression',
          regressions: [
            {
              flow: 'internal',
              name: 'pkg-b',
              version: '2.0.0',
              registryLatest: '2.1.0',
            },
          ],
        },
      });
    });

    test('skips an already-published version without guarding it', async () => {
      const plan = planOf(
        await preparePublishPlan(
          CONFIG,
          PACKAGES_STATE,
          ['stable'],
          'main',
          adapterReturning(
            { 'pkg-a': ['1.2.0', '2.0.0'] },
            { 'pkg-a': { latest: '2.0.0' } },
          ),
        ),
      );

      expect(plan.packagesToPublish).toEqual([]);
      expect(plan.alreadyPublished.map((p) => p.name)).toEqual(['pkg-a']);
    });
  });

  describe('publish order', () => {
    function stateWithDependencies(
      dependencies: Record<string, string[]>,
    ): PackagesState {
      return Object.fromEntries(
        Object.entries(PACKAGES_STATE).map(([name, pkgState]) => [
          name,
          {
            ...pkgState,
            dependencies: Object.fromEntries(
              (dependencies[name] ?? []).map((depName) => [
                depName,
                [{ type: 'prod' as const, versionSpecifier: '*' }],
              ]),
            ),
          },
        ]),
      );
    }

    test('orders packages to publish dependencies-first across flows', async () => {
      const workspace: PackagesState = stateWithDependencies({
        'pkg-a': ['pkg-b'],
      });

      const plan = planOf(
        await preparePublishPlan(
          CONFIG,
          workspace,
          ['stable', 'internal'],
          'main',
          adapterReturning({}),
        ),
      );

      expect(plan.packagesToPublish.map((p) => p.name)).toEqual([
        'pkg-b',
        'pkg-a',
      ]);
    });

    test('returns a dependency cycle among packages to publish as a problem', async () => {
      const workspace: PackagesState = stateWithDependencies({
        'pkg-a': ['pkg-b'],
        'pkg-b': ['pkg-a'],
      });

      const outcome = await preparePublishPlan(
        CONFIG,
        workspace,
        ['stable', 'internal'],
        'main',
        adapterReturning({}),
      );

      expect(outcome).toEqual({
        problem: { kind: 'dependency-cycle', packageName: 'pkg-a' },
      });
    });

    test('a latest regression wins over a cycle among the other packages', async () => {
      const guardConfig: VersionflowConfig = {
        releaseFlows: {
          stable: {
            type: 'stable',
            releaseBranch: 'main',
            include: ['pkg-a', 'pkg-b', 'pkg-c'],
          },
        },
      };
      const workspace: PackagesState = {
        'pkg-a': {
          packageJson: { name: 'pkg-a', version: '1.2.0' },
          absoluteDirPath: '/repo/pkg-a',
          dependencies: {},
        },
        'pkg-b': {
          packageJson: { name: 'pkg-b', version: '1.0.0' },
          absoluteDirPath: '/repo/pkg-b',
          dependencies: { 'pkg-c': [{ type: 'dev', versionSpecifier: '*' }] },
        },
        'pkg-c': {
          packageJson: { name: 'pkg-c', version: '1.0.0' },
          absoluteDirPath: '/repo/pkg-c',
          dependencies: { 'pkg-b': [{ type: 'dev', versionSpecifier: '*' }] },
        },
      };
      const getPublishedPackageInfo = vi.fn((pkg: string) =>
        Promise.resolve<PublishedPackageInfo>({
          versions: [],
          distTags: pkg === 'pkg-a' ? { latest: '2.0.0' } : {},
        }),
      );
      const adapter = { ...adapterReturning({}), getPublishedPackageInfo };

      const outcome = await preparePublishPlan(
        guardConfig,
        workspace,
        ['stable'],
        'main',
        adapter,
      );

      expect(outcome).toEqual({
        problem: {
          kind: 'latest-tag-regression',
          regressions: [
            {
              flow: 'stable',
              name: 'pkg-a',
              version: '1.2.0',
              registryLatest: '2.0.0',
            },
          ],
        },
      });
      // Every package was still asked about, in order, before the problem.
      expect(getPublishedPackageInfo.mock.calls).toEqual([
        ['pkg-a'],
        ['pkg-b'],
        ['pkg-c'],
      ]);
    });

    test('ignores a cycle among already-published packages', async () => {
      const workspace: PackagesState = stateWithDependencies({
        'pkg-a': ['pkg-b'],
        'pkg-b': ['pkg-a'],
      });

      const plan = planOf(
        await preparePublishPlan(
          CONFIG,
          workspace,
          ['stable', 'internal'],
          'main',
          adapterReturning({ 'pkg-a': ['1.2.0'], 'pkg-b': ['2.0.0-next.1'] }),
        ),
      );

      expect(plan.packagesToPublish).toEqual([]);
      expect(plan.alreadyPublished.map((p) => p.name)).toEqual([
        'pkg-a',
        'pkg-b',
      ]);
    });
  });
});
