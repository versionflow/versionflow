import type { VersionflowConfig } from '@versionflow/config';
import { describe, expect, it } from 'vitest';
import type { PackagesState } from '../../../shared/types/packages-state.js';
import { prepareSnapshotPublishPlan } from '../prepare-snapshot-publish-plan.js';
import { packageDetails } from '../../../test-support/package-details.js';

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    core: { type: 'stable', releaseBranch: 'main', include: ['@s/ui'] },
    apps: { type: 'stable', releaseBranch: 'main', include: ['@s/app'] },
  },
};

const PACKAGES_STATE: PackagesState = {
  '@s/app': packageDetails('@s/app', '1.0.0', {
    dependencies: {
      '@s/ui': [{ type: 'prod', versionSpecifier: 'workspace:*' }],
    },
  }),
  '@s/ui': packageDetails('@s/ui', '1.0.0'),
};

describe('prepareSnapshotPublishPlan', () => {
  const planned = prepareSnapshotPublishPlan({
    packageNames: ['@s/app', '@s/ui'],
    config: CONFIG,
    packagesState: PACKAGES_STATE,
    snapshotVersion: '0.0.0-20261020143005',
    registryUrl: 'http://reg.test/',
    tag: 'snapshot',
  });
  if ('problem' in planned) {
    throw new Error(`unexpected problem: ${planned.problem.kind}`);
  }
  const { plan } = planned;

  it('lists dependencies before dependents, each with version, tag, registry, flow and directory', () => {
    expect(plan.packagesToPublish).toEqual([
      {
        flow: 'core',
        name: '@s/ui',
        absoluteDirPath: '/repo/packages/@s/ui',
        version: '0.0.0-20261020143005',
        tag: 'snapshot',
        registryUrl: 'http://reg.test/',
      },
      {
        flow: 'apps',
        name: '@s/app',
        absoluteDirPath: '/repo/packages/@s/app',
        version: '0.0.0-20261020143005',
        tag: 'snapshot',
        registryUrl: 'http://reg.test/',
      },
    ]);
  });

  it('has nothing already published', () => {
    expect(plan.alreadyPublished).toEqual([]);
  });

  it('returns a dependency cycle as a problem', () => {
    expect(
      prepareSnapshotPublishPlan({
        packageNames: ['@s/app', '@s/ui'],
        config: CONFIG,
        packagesState: {
          '@s/app': packageDetails('@s/app', '1.0.0', {
            dependencies: {
              '@s/ui': [{ type: 'prod', versionSpecifier: 'workspace:*' }],
            },
          }),
          '@s/ui': packageDetails('@s/ui', '1.0.0', {
            dependencies: {
              '@s/app': [{ type: 'prod', versionSpecifier: 'workspace:*' }],
            },
          }),
        },
        snapshotVersion: '0.0.0-20261020143005',
        registryUrl: 'http://reg.test/',
        tag: 'snapshot',
      }),
    ).toEqual({
      problem: { kind: 'dependency-cycle', packageName: '@s/app' },
    });
  });
});
