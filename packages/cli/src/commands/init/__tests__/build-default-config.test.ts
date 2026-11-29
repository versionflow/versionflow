import { describe, expect, test } from 'vitest';

import { buildDefaultConfig } from '../build-default-config.js';
import { validateConfig } from '@versionflow/config';

describe('buildDefaultConfig', () => {
  test('writes one stable flow named "default" with every package, sorted', () => {
    expect(buildDefaultConfig(['ui', 'app', '@acme/tools'], 'main')).toEqual({
      releaseFlows: {
        default: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['@acme/tools', 'app', 'ui'],
        },
      },
    });
  });

  test('does not reorder the caller’s array', () => {
    const packageNames = ['ui', 'app'];

    buildDefaultConfig(packageNames, 'main');

    expect(packageNames).toEqual(['ui', 'app']);
  });

  test('produces a config the config package accepts', () => {
    expect(validateConfig(buildDefaultConfig(['app', 'ui'], 'main'))).toEqual(
      [],
    );
  });
});
