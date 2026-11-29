import { describe, expect, test } from 'vitest';

import type { PackagesState } from '../../../shared/types/packages-state.js';
import type { VersionflowConfig } from '@versionflow/config';
import { getPrivateFlowPackages } from '../get-private-flow-packages.js';
import { packageDetails } from '../../../test-support/package-details.js';

const PACKAGES_STATE: PackagesState = {
  app: packageDetails('app', '1.0.0'),
  service: packageDetails('service', '2.1.0', {
    packageJson: { private: true },
  }),
  worker: packageDetails('worker', '0.3.0', { packageJson: { private: true } }),
  outside: packageDetails('outside', '9.9.9', {
    packageJson: { private: true },
  }),
};

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    main: {
      type: 'stable',
      releaseBranch: 'main',
      include: ['app', 'service'],
    },
    jobs: { type: 'stable', releaseBranch: 'main', include: ['worker'] },
  },
};

describe('getPrivateFlowPackages', () => {
  test('lists the private packages of the given flows only', () => {
    expect(getPrivateFlowPackages(['main'], CONFIG, PACKAGES_STATE)).toEqual([
      { flow: 'main', name: 'service', version: '2.1.0' },
    ]);
  });

  test('covers every given flow', () => {
    expect(
      getPrivateFlowPackages(['main', 'jobs'], CONFIG, PACKAGES_STATE),
    ).toEqual([
      { flow: 'main', name: 'service', version: '2.1.0' },
      { flow: 'jobs', name: 'worker', version: '0.3.0' },
    ]);
  });
});
