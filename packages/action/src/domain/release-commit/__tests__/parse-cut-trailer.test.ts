import { describe, expect, it } from 'vitest';
import { parseCutTrailer } from '../parse-cut-trailer.js';

describe('parseCutTrailer', () => {
  it('takes the last Cut line', () => {
    expect(
      parseCutTrailer(
        'Release main\n\nCut: aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\nCut: bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\n',
      ),
    ).toBe('bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
  });

  it.each([
    'Release main',
    'Release main\n\nCut: abc1234\n',
    'Release main\n\nCut: AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA\n',
    'Release main\n\n> Cut: aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n',
  ])('finds no trailer in %j', (message) => {
    expect(parseCutTrailer(message)).toBeUndefined();
  });
});
