import { afterEach, describe, expect, test, vi } from 'vitest';

import { getWorkspaceRoot } from '../get-workspace-root.js';

describe('getWorkspaceRoot', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('returns the working directory', () => {
    vi.spyOn(process, 'cwd').mockReturnValue('/x');

    expect(getWorkspaceRoot()).toBe('/x');
  });
});
