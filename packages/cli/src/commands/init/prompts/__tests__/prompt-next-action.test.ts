import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { PackagesState } from '../../../../shared/types/packages-state.js';
import { promptNextAction } from '../prompt-next-action.js';
import { stripAnsi } from '../../../../test-support/strip-ansi.js';

const mocks = vi.hoisted(() => ({
  select: vi.fn<(config: { choices: { name: string }[] }) => Promise<string>>(
    () => Promise.resolve('finish'),
  ),
}));

vi.mock('@inquirer/prompts', () => ({ select: mocks.select }));

const PACKAGES_STATE: PackagesState = {
  app: {
    packageJson: { name: 'app', version: '1.0.0' },
    dependencies: {},
    absoluteDirPath: '/ws/packages/app',
  },
};

describe('promptNextAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('labels the choices with how many flows and presets exist', async () => {
    await promptNextAction({ releaseFlows: {} }, PACKAGES_STATE);

    expect(
      mocks.select.mock.calls[0]?.[0].choices.map((choice) =>
        stripAnsi(choice.name),
      ),
    ).toEqual([
      'Add a release flow (0 created)',
      'Add a change preset (0 created)',
      'Finish setup',
    ]);
  });

  test('says so when every package is already in a flow, before the count', async () => {
    await promptNextAction(
      {
        releaseFlows: {
          main: { type: 'stable', releaseBranch: 'main', include: ['app'] },
        },
      },
      PACKAGES_STATE,
    );

    expect(
      stripAnsi(mocks.select.mock.calls[0]?.[0].choices[0]?.name ?? ''),
    ).toBe('Add a release flow (all packages assigned already) (1 created)');
  });
});
