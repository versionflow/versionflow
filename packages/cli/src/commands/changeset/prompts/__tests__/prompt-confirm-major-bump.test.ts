import { beforeEach, describe, expect, test, vi } from 'vitest';

import { confirm } from '@inquirer/prompts';
import { promptConfirmMajorBump } from '../prompt-confirm-major-bump.js';
import { exitPromptError } from '../../../../test-support/exit-prompt-error.js';

vi.mock('@inquirer/prompts', () => ({ confirm: vi.fn() }));

const mockedConfirm = vi.mocked(confirm);

describe('promptConfirmMajorBump', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('lets exiting the prompt (Ctrl-C) propagate instead of declining', async () => {
    mockedConfirm.mockRejectedValueOnce(exitPromptError());

    await expect(promptConfirmMajorBump()).rejects.toMatchObject({
      name: 'ExitPromptError',
    });
  });
});
