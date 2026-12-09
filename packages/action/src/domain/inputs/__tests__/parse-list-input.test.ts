import { describe, expect, it } from 'vitest';
import { parseListInput } from '../parse-list-input.js';

describe('parseListInput', () => {
  it('splits on commas and trims every item', () => {
    expect(parseListInput(' a , b,c ')).toEqual(['a', 'b', 'c']);
  });

  it('drops empty items', () => {
    expect(parseListInput('a,, ,b,')).toEqual(['a', 'b']);
  });

  it.each([undefined, '', ' , '])('gives no items for %j', (raw) => {
    expect(parseListInput(raw)).toEqual([]);
  });
});
