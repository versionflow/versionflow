import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { PackagesState } from '../../../../shared/types/packages-state.js';
import type { promptAndAddNewReleaseFlow } from '../prompt-and-add-new-release-flow.js';
import type { promptNextAction } from '../prompt-next-action.js';
import { promptConfig } from '../prompt-config.js';

const mocks = vi.hoisted(() => ({
  promptNextAction: vi.fn<typeof promptNextAction>(),
  promptAndAddNewReleaseFlow: vi.fn<typeof promptAndAddNewReleaseFlow>(() =>
    Promise.resolve(),
  ),
  promptAddNewChangePreset: vi.fn(() => Promise.resolve()),
  startNewConfigPrompt: vi.fn(),
}));

vi.mock('../prompt-next-action.js', () => ({
  promptNextAction: mocks.promptNextAction,
}));
vi.mock('../prompt-and-add-new-release-flow.js', () => ({
  promptAndAddNewReleaseFlow: mocks.promptAndAddNewReleaseFlow,
}));
vi.mock('../prompt-add-new-change-preset.js', () => ({
  promptAddNewChangePreset: mocks.promptAddNewChangePreset,
}));
vi.mock('../utils/start-new-config-prompt.js', () => ({
  startNewConfigPrompt: mocks.startNewConfigPrompt,
}));

const PACKAGES_STATE: PackagesState = {
  app: {
    packageJson: { name: 'app', version: '1.0.0' },
    dependencies: {},
    absoluteDirPath: '/ws/packages/app',
  },
};

function answerNextActions(
  ...actions: Awaited<ReturnType<typeof promptNextAction>>[]
) {
  for (const action of actions) {
    mocks.promptNextAction.mockResolvedValueOnce(action);
  }
}

describe('promptConfig', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.promptNextAction.mockReset();
  });

  test('starts a new screen before every next action except the first', async () => {
    answerNextActions('add-flow', 'add-change-preset', 'finish');

    await promptConfig(PACKAGES_STATE);

    const next = mocks.promptNextAction.mock.invocationCallOrder;
    const start = mocks.startNewConfigPrompt.mock.invocationCallOrder;
    const addFlow = mocks.promptAndAddNewReleaseFlow.mock.invocationCallOrder;
    const addPreset = mocks.promptAddNewChangePreset.mock.invocationCallOrder;

    expect(next).toHaveLength(3);
    expect(start).toHaveLength(2);
    expect(addFlow).toHaveLength(1);
    expect(addPreset).toHaveLength(1);

    const order = [
      next[0],
      addFlow[0],
      start[0],
      next[1],
      addPreset[0],
      start[1],
      next[2],
    ].map((value) => value ?? Number.NaN);

    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  test('passes the same packages to every prompt that needs them', async () => {
    answerNextActions('add-flow', 'add-flow', 'finish');

    const config = await promptConfig(PACKAGES_STATE);

    expect(mocks.promptNextAction).toHaveBeenCalledTimes(3);
    for (const [configArg, packagesArg] of mocks.promptNextAction.mock.calls) {
      expect(configArg).toBe(config);
      expect(packagesArg).toBe(PACKAGES_STATE);
    }

    expect(mocks.promptAndAddNewReleaseFlow).toHaveBeenCalledTimes(2);
    for (const [configArg, packagesArg] of mocks.promptAndAddNewReleaseFlow.mock
      .calls) {
      expect(configArg).toBe(config);
      expect(packagesArg).toBe(PACKAGES_STATE);
    }
  });

  test('finishing straight away starts no new screen', async () => {
    answerNextActions('finish');

    await expect(promptConfig(PACKAGES_STATE)).resolves.toEqual({
      releaseFlows: {},
    });

    expect(mocks.startNewConfigPrompt).not.toHaveBeenCalled();
    expect(mocks.promptNextAction).toHaveBeenCalledOnce();
  });
});
