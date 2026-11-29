import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { VersionflowConfig } from '@versionflow/config';
import { stripAnsi } from '../../test-support/strip-ansi.js';
import { promptSelectPackages } from '../prompt-select-packages.js';
import { promptSelectWorkspacePackages } from '../prompt-select-workspace-packages.js';

vi.mock('../prompt-select-packages.js', () => ({
  promptSelectPackages: vi.fn(),
}));

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    main: { type: 'stable', releaseBranch: 'main', include: ['a', 'b', 'c'] },
  },
};

const promptSelectPackagesMock = vi.mocked(promptSelectPackages);

type PromptInput = Parameters<typeof promptSelectPackages>[0];

function promptInput(): PromptInput {
  const [input] = promptSelectPackagesMock.mock.calls[0] ?? [];
  if (input === undefined) throw new Error('promptSelectPackages not called');
  return input;
}

describe('promptSelectWorkspacePackages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    promptSelectPackagesMock.mockResolvedValue(['a']);
  });

  test('groups the packages around the changed ones and returns the answer', async () => {
    const isSelectable = (packageName: string) => packageName !== 'b';

    const answer = await promptSelectWorkspacePackages({
      message: 'Pick',
      config: CONFIG,
      changedPackages: { packageNames: new Set(['a']), baseRef: 'main' },
      isSelectable,
    });

    expect(answer).toEqual(['a']);
    expect(promptSelectPackagesMock).toHaveBeenCalledOnce();
    expect(promptSelectPackagesMock).toHaveBeenCalledWith({
      message: 'Pick',
      groups: [
        {
          key: 'changed',
          label: expect.any(String) as unknown,
          packages: [{ value: 'a', name: expect.any(String) as unknown }],
        },
        { key: 'main', label: 'main', packages: [{ value: 'c' }] },
      ],
      validate: expect.any(Function) as unknown,
    });
    expect(stripAnsi(promptInput().groups[0]?.label ?? '')).toBe(
      'Changed since main',
    );
    expect(stripAnsi(promptInput().groups[0]?.packages[0]?.name ?? '')).toBe(
      'a  main',
    );
  });

  test('requires at least one package', async () => {
    await promptSelectWorkspacePackages({
      message: 'Pick',
      config: CONFIG,
      changedPackages: { packageNames: new Set(['a']), baseRef: 'main' },
    });

    const { validate } = promptInput();
    expect(validate?.({})).toBe('At least 1 package needs to be selected');
    expect(validate?.({ g: ['a'] })).toBe(true);
  });

  test('without a detection, groups with no changed packages and no base', async () => {
    await promptSelectWorkspacePackages({
      message: 'Pick',
      config: CONFIG,
      changedPackages: undefined,
    });

    expect(promptInput().groups).toEqual([
      {
        key: 'main',
        label: 'main',
        packages: [{ value: 'a' }, { value: 'b' }, { value: 'c' }],
      },
    ]);
  });
});
