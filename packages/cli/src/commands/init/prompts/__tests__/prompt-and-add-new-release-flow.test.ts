import { beforeEach, describe, expect, test, vi } from 'vitest';

import { promptAndAddNewReleaseFlow } from '../prompt-and-add-new-release-flow.js';
import type { promptObjectKey } from '../../../../prompts/prompt-object-key.js';

const mocks = vi.hoisted(() => ({
  select: vi.fn(),
  input: vi.fn(),
  promptObjectKey: vi.fn<typeof promptObjectKey>(),
  promptSelectPackages: vi.fn(),
}));

vi.mock('@inquirer/prompts', () => ({
  select: mocks.select,
  confirm: vi.fn(),
  input: mocks.input,
}));
vi.mock('../../../../prompts/prompt-select-packages.js', () => ({
  promptSelectPackages: mocks.promptSelectPackages,
}));
vi.mock('../utils/get-suggested-release-branch.js', () => ({
  getSuggestedReleaseBranch: vi.fn(),
}));
vi.mock('../../../../effects/terminal/index.js', () => ({
  logger: { info: vi.fn() },
}));
vi.mock('../../../../prompts/prompt-object-key.js', () => ({
  promptObjectKey: mocks.promptObjectKey,
}));
vi.mock('../utils/start-new-config-prompt.js', () => ({
  startNewConfigPrompt: vi.fn(),
}));

type Validate = (value: string) => string | boolean;

describe('promptAndAddNewReleaseFlow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('asks for the flow name and checks it against the flows already configured', async () => {
    const stopAfterFlowName = new Error('stop after the flow name question');
    mocks.select.mockResolvedValue('stable');
    mocks.promptObjectKey.mockRejectedValue(stopAfterFlowName);

    await expect(
      promptAndAddNewReleaseFlow(
        {
          releaseFlows: {
            main: { type: 'stable', releaseBranch: 'main', include: ['app'] },
          },
        },
        {},
      ),
    ).rejects.toBe(stopAfterFlowName);

    const [options] = mocks.promptObjectKey.mock.calls[0] as [
      { message: string; validate: Validate },
    ];
    expect(options.message).toBe('Enter release flow name');
    expect(options.validate('main')).toBe(
      'Release flow with this name already exists',
    );
    expect(options.validate('next')).toBe(true);
  });

  test('asks for the prerelease stage name and rejects the reserved names', async () => {
    const stopAfterStageName = new Error('stop after the stage name question');
    mocks.select.mockResolvedValue('prerelease');
    mocks.promptObjectKey
      .mockResolvedValueOnce('next')
      .mockRejectedValueOnce(stopAfterStageName);
    mocks.promptSelectPackages.mockResolvedValue(['app']);
    mocks.input.mockResolvedValue('main');

    await expect(
      promptAndAddNewReleaseFlow({ releaseFlows: {} }, {}),
    ).rejects.toBe(stopAfterStageName);

    const [options] = mocks.promptObjectKey.mock.calls[1] as [
      { message: string; validate: Validate },
    ];
    expect(options.message).toBe('Enter prerelease stage name');
    expect(options.validate('beta')).toBe(true);
    expect(options.validate('stable')).toBe(
      '"stable" is a reserved name and cannot be used for prerelease stage name',
    );
    expect(options.validate('__proto__')).toBe(
      '"__proto__" is a reserved name and cannot be used for prerelease stage name',
    );
  });
});
