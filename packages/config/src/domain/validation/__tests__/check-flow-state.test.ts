import { describe, expect, test } from 'vitest';

import { checkFlowState } from '../check-flow-state.js';

describe('checkFlowState', () => {
  test('should return a valid flow state', () => {
    expect(
      checkFlowState({
        stages: { next: { releasedChangesets: ['a.md'] } },
      }),
    ).toEqual({
      flowState: { stages: { next: { releasedChangesets: ['a.md'] } } },
    });
  });

  test('should name the key and both types when a value has the wrong type', () => {
    expect(
      checkFlowState({ stages: { next: { releasedChangesets: 'a.md' } } }),
    ).toEqual({
      problems: [
        {
          message: '"releasedChangesets" must be an array, not a string',
          location: {
            kind: 'json',
            value: 'stages.next.releasedChangesets',
          },
        },
      ],
    });
  });

  test('should name an unknown key', () => {
    expect(checkFlowState({ stages: {}, version: '1.0.0' })).toEqual({
      problems: [{ message: 'Unknown key "version"' }],
    });
  });

  test('should return a problem if a stage is named "__proto__"', () => {
    expect(
      checkFlowState(
        JSON.parse(
          '{ "stages": { "__proto__": { "releasedChangesets": ["a.md"] } } }',
        ),
      ),
    ).toEqual({
      problems: [
        {
          message:
            '"__proto__" is a reserved name and cannot be used for prerelease stage name',
          location: { kind: 'json', value: 'stages.__proto__' },
        },
      ],
    });
  });
});
