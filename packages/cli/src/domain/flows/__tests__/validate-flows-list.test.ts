import { describe, expect, test } from 'vitest';

import type { VersionflowConfig } from '@versionflow/config';
import { validateFlowsList } from '../validate-flows-list.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    stable: { type: 'stable', releaseBranch: 'main', include: [] },
  },
};

describe('validateFlowsList', () => {
  test('returns a problem that keeps invalid flow names quoted so they survive color stripping', () => {
    const problem = validateFlowsList(['nope'], CONFIG);

    expect(stripAnsi(problem?.message ?? '')).toContain('"nope"');
    expect(problem).not.toHaveProperty('location');
  });

  test('returns undefined when every flow is defined', () => {
    expect(validateFlowsList(['stable'], CONFIG)).toBeUndefined();
  });

  test('reports a flow that is not defined but is named like an Object property', () => {
    const problem = validateFlowsList(['constructor', 'toString'], CONFIG);

    expect(stripAnsi(problem?.message ?? '')).toBe(
      'Invalid flows option. The following flow(s) are not defined in VersionFlow config: "constructor", "toString"',
    );
  });
});
