import { beforeEach, describe, expect, test, vi } from 'vitest';

import { confirm } from '@inquirer/prompts';
import { promptConfirmPublish } from '../prompt-confirm-publish.js';
import { exitPromptError } from '../../test-support/exit-prompt-error.js';

vi.mock('@inquirer/prompts', () => ({ confirm: vi.fn() }));

const mockedConfirm = vi.mocked(confirm);

describe('promptConfirmPublish', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('returns the answer', async () => {
    mockedConfirm.mockResolvedValueOnce(true);
    expect(await promptConfirmPublish()).toBe(true);

    mockedConfirm.mockResolvedValueOnce(false);
    expect(await promptConfirmPublish()).toBe(false);
  });

  test('lets exiting the prompt (Ctrl-C) propagate instead of declining', async () => {
    mockedConfirm.mockRejectedValueOnce(exitPromptError());

    await expect(promptConfirmPublish()).rejects.toMatchObject({
      name: 'ExitPromptError',
    });
  });
});
