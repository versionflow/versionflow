import { describe, expect, test } from 'vitest';

import { stripAnsi } from '../../../test-support/strip-ansi.js';
import type { PublishResults } from '../../../shared/types/publish.js';
import { formatPublishResults } from '../format-publish-results.js';

describe('formatPublishResults', () => {
  test('groups results under their own flow heading, not a flattened list', () => {
    const results: PublishResults = {
      published: [
        { flow: 'stable', name: 'pkg-a', version: '1.2.0', tag: 'latest' },
      ],
      failed: [
        { flow: 'stable', name: 'pkg-b', version: '1.2.0', error: 'boom' },
      ],
      skipped: [{ flow: 'internal', name: 'pkg-c', version: '3.0.0' }],
    };

    const output = formatPublishResults(results);

    const stableHeadingIndex = output.indexOf('stable');
    const internalHeadingIndex = output.indexOf('internal');
    const pkgAIndex = output.indexOf('pkg-a');
    const pkgBIndex = output.indexOf('pkg-b');
    const pkgCIndex = output.indexOf('pkg-c');

    expect(stableHeadingIndex).toBeGreaterThanOrEqual(0);
    expect(internalHeadingIndex).toBeGreaterThan(stableHeadingIndex);

    // pkg-a and pkg-b belong under 'stable', before the 'internal' heading.
    expect(pkgAIndex).toBeGreaterThan(stableHeadingIndex);
    expect(pkgAIndex).toBeLessThan(internalHeadingIndex);
    expect(pkgBIndex).toBeGreaterThan(stableHeadingIndex);
    expect(pkgBIndex).toBeLessThan(internalHeadingIndex);

    // pkg-c belongs under 'internal', which comes after it.
    expect(pkgCIndex).toBeGreaterThan(internalHeadingIndex);
  });

  test('renders the correct version, tag, and error on each package line', () => {
    const results: PublishResults = {
      published: [
        { flow: 'stable', name: 'pkg-a', version: '1.2.0', tag: 'latest' },
      ],
      failed: [
        { flow: 'stable', name: 'pkg-b', version: '1.5.0', error: 'boom' },
      ],
      skipped: [{ flow: 'internal', name: 'pkg-c', version: '3.0.0' }],
    };

    const output = formatPublishResults(results);
    const lines = output.split('\n');

    const pkgALine = lines.find((line) => line.includes('pkg-a'));
    const pkgBLine = lines.find((line) => line.includes('pkg-b'));
    const pkgCLine = lines.find((line) => line.includes('pkg-c'));

    expect(pkgALine).toBeDefined();
    if (pkgALine) {
      expect(pkgALine).toContain('1.2.0');
      expect(pkgALine).toContain('latest');
      // Ensure fields aren't swapped: pkg-a's line must not carry pkg-b's version/error.
      expect(pkgALine).not.toContain('1.5.0');
      expect(pkgALine).not.toContain('boom');
      // Intra-line order: version must appear before tag
      const pkgAVersionIndex = pkgALine.indexOf('1.2.0');
      const pkgATagIndex = pkgALine.indexOf('latest');
      expect(pkgAVersionIndex).toBeGreaterThanOrEqual(0);
      expect(pkgATagIndex).toBeGreaterThanOrEqual(0);
      expect(pkgAVersionIndex).toBeLessThan(pkgATagIndex);
    }

    expect(pkgBLine).toBeDefined();
    if (pkgBLine) {
      expect(pkgBLine).toContain('1.5.0');
      expect(pkgBLine).toContain('boom');
      // Intra-line order: version must appear before error
      const pkgBVersionIndex = pkgBLine.indexOf('1.5.0');
      const pkgBErrorIndex = pkgBLine.indexOf('boom');
      expect(pkgBVersionIndex).toBeGreaterThanOrEqual(0);
      expect(pkgBErrorIndex).toBeGreaterThanOrEqual(0);
      expect(pkgBVersionIndex).toBeLessThan(pkgBErrorIndex);
    }

    expect(pkgCLine).toBeDefined();
    expect(pkgCLine).toContain('3.0.0');
  });

  test('marks every row with its status glyph', () => {
    const results: PublishResults = {
      published: [
        { flow: 'stable', name: 'pkg-a', version: '1.2.0', tag: 'latest' },
      ],
      failed: [
        {
          flow: 'stable',
          name: 'pkg-b',
          version: '1.2.0',
          error: 'EPUBLISHCONFLICT',
        },
      ],
      skipped: [{ flow: 'stable', name: 'pkg-c', version: '1.2.0' }],
    };

    const lines = stripAnsi(formatPublishResults(results)).split('\n');

    expect(lines[1]).toBe('    ✓ pkg-a  1.2.0  (latest)');
    expect(lines[2]).toBe('    ✗ pkg-b  1.2.0  EPUBLISHCONFLICT');
    expect(lines[3]).toBe('    • pkg-c  1.2.0  (skipped)');
  });
});
