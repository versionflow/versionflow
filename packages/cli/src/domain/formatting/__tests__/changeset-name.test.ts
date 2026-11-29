import { changesetName } from '../changeset-name.js';
import { describe, expect, test } from 'vitest';

import path from 'node:path';
import { stripAnsi } from '../../../test-support/strip-ansi.js';

describe('changesetName', () => {
  test('renders only the basename, dropping the flow directory', () => {
    const absolute = path.join(
      process.cwd(),
      '.versionflow',
      'stable',
      'tidy-pugs-shave.md',
    );

    expect(stripAnsi(changesetName(absolute))).toBe('tidy-pugs-shave.md');
  });
});
