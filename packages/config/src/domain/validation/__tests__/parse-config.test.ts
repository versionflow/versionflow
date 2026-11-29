import { describe, expect, test } from 'vitest';

import { MINIMUM_VALID_CONFIG } from '../../../test-support/minimum-valid-config.js';
import { parseConfig } from '../parse-config.js';

describe('parseConfig', () => {
  test('reports text that is not JSON', () => {
    const result = parseConfig('{');

    expect('problems' in result && result.problems).toHaveLength(1);
    expect(
      'problems' in result &&
        result.problems[0]?.message.startsWith(
          'Config file is not a valid JSON: ',
        ),
    ).toBe(true);
  });

  test('returns the config when it is valid', () => {
    expect(parseConfig(JSON.stringify(MINIMUM_VALID_CONFIG))).toEqual({
      config: MINIMUM_VALID_CONFIG,
    });
  });

  test('returns the problems of a config that is JSON but not valid', () => {
    const invalid = { releaseFlows: 'not-an-object' };

    expect(parseConfig(JSON.stringify(invalid))).toEqual({
      problems: [
        {
          message: '"releaseFlows" must be an object, not a string',
          location: { kind: 'json', value: 'releaseFlows' },
        },
      ],
    });
  });
});
