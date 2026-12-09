import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { appendSummary } from '../append-summary.js';

describe('appendSummary', () => {
  let directory = '';

  beforeEach(() => {
    directory = mkdtempSync(path.join(tmpdir(), 'append-summary-'));
  });

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it('appends the markdown and a newline after what the file holds', () => {
    const file = path.join(directory, 'summary');
    writeFileSync(file, '### Earlier\n');

    appendSummary(file, '### Publish: published');

    expect(readFileSync(file, 'utf8')).toBe(
      '### Earlier\n### Publish: published\n',
    );
  });
});
