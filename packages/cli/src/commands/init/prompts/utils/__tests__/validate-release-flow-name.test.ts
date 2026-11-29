import { describe, expect, test } from 'vitest';

import { validateReleaseFlowName } from '../validate-release-flow-name.js';

describe('validateReleaseFlowName', () => {
  test.each(['main', 'v1.x', 'next_2'])('accepts %j', (name) => {
    expect(validateReleaseFlowName(name, [])).toBe(true);
  });

  test.each(['.hidden', '..', '-x', '_x', '__proto__'])(
    'rejects %j, which does not start with a letter or digit',
    (name) => {
      expect(validateReleaseFlowName(name, [])).toBe(
        'Must start with a letter or digit',
      );
    },
  );

  test('rejects a name another flow already has', () => {
    expect(validateReleaseFlowName('main', ['next', 'main'])).toBe(
      'Release flow with this name already exists',
    );
  });
});
