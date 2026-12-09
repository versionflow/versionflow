import { describe, expect, it } from 'vitest';
import { parseBooleanInput } from '../parse-boolean-input.js';

describe('parseBooleanInput', () => {
  it.each([
    { raw: 'true', value: true },
    { raw: 'TRUE', value: true },
    { raw: 'false', value: false },
    { raw: 'False', value: false },
  ])('reads $raw as $value', ({ raw, value }) => {
    expect(parseBooleanInput('freeze', raw, !value)).toEqual({
      ok: true,
      value,
    });
  });

  it.each([undefined, ''])('gives the fallback for %j', (raw) => {
    expect(parseBooleanInput('freeze', raw, true)).toEqual({
      ok: true,
      value: true,
    });
  });

  it('names the input and quotes the value it rejects', () => {
    expect(parseBooleanInput('draft', 'yes\n::notice::x', false)).toEqual({
      ok: false,
      problems: ['`draft` must be `true` or `false`, got "yes\\n::notice::x".'],
    });
  });
});
