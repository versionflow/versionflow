import { describe, expect, test } from 'vitest';

import { parseFlowState } from '../parse-flow-state.js';

describe('parseFlowState', () => {
  test('reports text that is not JSON', () => {
    const result = parseFlowState('{');

    expect('problems' in result && result.problems).toHaveLength(1);
    expect(
      'problems' in result &&
        result.problems[0]?.message.startsWith(
          'Flow state file is not a valid JSON: ',
        ),
    ).toBe(true);
  });

  test('returns the flow state when it is valid', () => {
    const state = { stages: { next: { releasedChangesets: ['a.md'] } } };

    expect(parseFlowState(JSON.stringify(state))).toEqual({
      flowState: state,
    });
  });

  test('returns the problems of a flow state that is JSON but not valid', () => {
    expect(parseFlowState('{"stages":[]}')).toEqual({
      problems: [
        {
          message: '"stages" must be an object, not an array',
          location: { kind: 'json', value: 'stages' },
        },
      ],
    });
  });
});
