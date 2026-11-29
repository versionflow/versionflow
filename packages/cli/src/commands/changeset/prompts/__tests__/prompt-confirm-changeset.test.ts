import { beforeEach, describe, expect, test, vi } from 'vitest';

import { confirm } from '@inquirer/prompts';
import { promptConfirmChangeset } from '../prompt-confirm-changeset.js';
import { exitPromptError } from '../../../../test-support/exit-prompt-error.js';

vi.mock('@inquirer/prompts', () => ({ confirm: vi.fn() }));

const mockedConfirm = vi.mocked(confirm);

describe('promptConfirmChangeset', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('lets exiting the prompt (Ctrl-C) propagate instead of declining', async () => {
    mockedConfirm.mockRejectedValueOnce(exitPromptError());

    await expect(promptConfirmChangeset()).rejects.toMatchObject({
      name: 'ExitPromptError',
    });
  });
});
