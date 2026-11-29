import { describe, expect, test } from 'vitest';

import { formatFlowGroups } from '../format-flow-groups.js';

describe('formatFlowGroups', () => {
  test('puts the flow at level 0, headings at level 1 and rows at level 2', () => {
    const output = formatFlowGroups([
      {
        flow: 'stable',
        sections: [{ heading: 'To publish', rows: ['pkg-a  1.2.0'] }],
      },
    ]);

    expect(output.split('\n')).toEqual([
      'stable',
      '  To publish',
      '    pkg-a  1.2.0',
      '',
    ]);
  });

  test('drops sections that have no rows', () => {
    const output = formatFlowGroups([
      {
        flow: 'stable',
        sections: [
          { heading: 'To publish', rows: ['pkg-a  1.2.0'] },
          { heading: 'Already published', rows: [] },
        ],
      },
    ]);

    expect(output).not.toContain('Already published');
  });

  test('returns an empty string for no groups', () => {
    expect(formatFlowGroups([])).toBe('');
  });

  test('omits a group entirely when all of its sections are empty', () => {
    const output = formatFlowGroups([
      { flow: 'internal', sections: [{ heading: 'To publish', rows: [] }] },
    ]);

    expect(output).toBe('');
  });

  test('renders rows of a section that has no heading', () => {
    const output = formatFlowGroups([
      { flow: 'stable', sections: [{ rows: ['✓ pkg-a  1.2.0'] }] },
    ]);

    expect(output.split('\n')).toEqual(['stable', '    ✓ pkg-a  1.2.0', '']);
  });

  test('separates consecutive groups with a blank line', () => {
    const output = formatFlowGroups([
      { flow: 'stable', sections: [{ rows: ['pkg-a'] }] },
      { flow: 'internal', sections: [{ rows: ['pkg-b'] }] },
    ]);

    expect(output.split('\n')).toEqual([
      'stable',
      '    pkg-a',
      '',
      'internal',
      '    pkg-b',
      '',
    ]);
  });
});
