import { beforeEach, describe, expect, test, vi } from 'vitest';

import { heading, hint } from '../../../../../domain/formatting/index.js';
import type * as ProcessModule from '../../../../../effects/process/index.js';
import { startNewConfigPrompt } from '../start-new-config-prompt.js';

const mocks = vi.hoisted(() => ({
  clearScreen: vi.fn(),
  writeStdout: vi.fn(),
}));

vi.mock('../../../../../effects/process/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ProcessModule>()),
  clearScreen: mocks.clearScreen,
  writeStdout: mocks.writeStdout,
}));

describe('startNewConfigPrompt', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('clears the screen once, then prints the header', () => {
    startNewConfigPrompt();

    expect(mocks.clearScreen).toHaveBeenCalledOnce();
    expect(mocks.clearScreen.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.writeStdout.mock.invocationCallOrder[0] ?? 0,
    );
    expect(mocks.writeStdout.mock.calls).toEqual([
      [heading('Initializing VersionFlow configuration') + '\n'],
      ['\n'],
      [
        hint(
          'You can edit the configuration file at any time later.\nRead the docs at https://versionflow.github.io/versionflow/ to understand what configuration options you need.',
        ) + '\n',
      ],
      ['\n'],
    ]);
  });
});
