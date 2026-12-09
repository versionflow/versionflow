import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { appendOutputs } from '../append-outputs.js';

const OUTPUT_BLOCK = /^(.+?)<<(.+)\n([\s\S]*?)\n\2\n/gm;

describe('appendOutputs', () => {
  let directory = '';

  beforeEach(() => {
    directory = mkdtempSync(path.join(tmpdir(), 'append-outputs-'));
  });

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it('appends one block per output that parses back to the same value', () => {
    const file = path.join(directory, 'output');
    writeFileSync(file, 'earlier=1\n');

    appendOutputs(file, { state: 'created', packages: '[\n]' });

    const written = readFileSync(file, 'utf8');
    const blocks = [...written.matchAll(OUTPUT_BLOCK)];
    expect(written.startsWith('earlier=1\n')).toBe(true);
    expect(blocks.map((block) => [block[1], block[3]])).toEqual([
      ['state', 'created'],
      ['packages', '[\n]'],
    ]);
    expect(blocks.map((block) => block[0]).join('')).toBe(
      written.slice('earlier=1\n'.length),
    );
    for (const block of blocks) {
      expect(['created', '[\n]'].join('\n')).not.toContain(block[2]);
    }
  });

  it('gives every block a delimiter of its own', () => {
    const file = path.join(directory, 'output');

    appendOutputs(file, { a: '1', b: '2' });
    appendOutputs(file, { c: '3' });

    const delimiters = [
      ...readFileSync(file, 'utf8').matchAll(OUTPUT_BLOCK),
    ].map((block) => block[2]);
    expect(delimiters).toHaveLength(3);
    expect(new Set(delimiters).size).toBe(3);
  });
});
