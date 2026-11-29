import { beforeEach, describe, expect, test, vi } from 'vitest';

import { promptAddNewChangePreset } from '../prompt-add-new-change-preset.js';

const mocks = vi.hoisted(() => ({
  promptObjectKey: vi.fn(),
}));

vi.mock('@inquirer/prompts', () => ({
  select: vi.fn(),
  confirm: vi.fn(),
  input: vi.fn(),
}));
vi.mock('../../../../prompts/prompt-object-key.js', () => ({
  promptObjectKey: mocks.promptObjectKey,
}));

type Validate = (value: string) => string | boolean;

/** Runs the prompts up to the preset name question and returns its validator. */
async function getPresetNameValidator(): Promise<Validate> {
  const stopAfterPresetName = new Error('stop after the preset name question');
  mocks.promptObjectKey.mockRejectedValue(stopAfterPresetName);

  await expect(
    promptAddNewChangePreset({
      releaseFlows: {},
      changePresets: {
        fix: {
          description: 'Fix',
          bumpType: 'patch',
          changelogCategoryLabel: 'Fixes',
        },
      },
    }),
  ).rejects.toBe(stopAfterPresetName);

  const [options] = mocks.promptObjectKey.mock.calls[0] as [
    { message: string; validate: Validate },
  ];
  expect(options.message).toBe('Enter preset name');

  return options.validate;
}

describe('promptAddNewChangePreset — preset name', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test.each(['feature', 'docs', 'proto'])('accepts %j', async (name) => {
    const validate = await getPresetNameValidator();

    expect(validate(name)).toBe(true);
  });

  test('rejects "__proto__", which is a reserved name', async () => {
    const validate = await getPresetNameValidator();

    expect(validate('__proto__')).toBe(
      '"__proto__" is a reserved name and cannot be used for change preset name',
    );
  });

  test('rejects a name another preset already has', async () => {
    const validate = await getPresetNameValidator();

    expect(validate('fix')).toBe('Change preset with this name already exists');
  });
});
