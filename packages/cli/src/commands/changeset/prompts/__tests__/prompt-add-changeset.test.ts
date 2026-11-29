import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { VersionflowConfig } from '@versionflow/config';
import { input, select } from '@inquirer/prompts';
import { promptAddChangeset } from '../prompt-add-changeset.js';
import { promptSelectPackages } from '../../../../prompts/prompt-select-packages.js';

vi.mock('@inquirer/prompts', () => ({
  Separator: function Separator(this: { type: string }) {
    this.type = 'separator';
  },
  input: vi.fn(),
  select: vi.fn(),
}));

vi.mock('../../../../prompts/prompt-select-packages.js', () => ({
  promptSelectPackages: vi.fn(),
}));

const CONFIG_WITH_PRESETS: VersionflowConfig = {
  releaseFlows: {
    product: { type: 'stable', releaseBranch: 'main', include: ['app'] },
  },
  changePresets: {
    fix: {
      description: 'A bug fix',
      bumpType: 'patch',
      changelogCategoryLabel: 'Fixes',
    },
    chore: { description: 'Internal', excludeFromChangelog: true },
  },
};

let mockConfig: VersionflowConfig = CONFIG_WITH_PRESETS;

const selectMock = vi.mocked(select);
const inputMock = vi.mocked(input);

beforeEach(() => {
  vi.clearAllMocks();
  mockConfig = CONFIG_WITH_PRESETS;
});

describe('promptAddChangeset', () => {
  test('asks nothing when everything is answered', async () => {
    const result = await promptAddChangeset(
      {
        packages: ['app'],
        message: 'Hi',
        changeDetails: {
          bumpType: 'minor',
          changelogCategoryLabel: 'Features',
        },
      },
      { config: mockConfig, changedPackages: undefined },
    );

    expect(selectMock).not.toHaveBeenCalled();
    expect(inputMock).not.toHaveBeenCalled();
    expect(vi.mocked(promptSelectPackages)).not.toHaveBeenCalled();
    expect(result.askedAnyQuestion).toBe(false);
    expect(result.bumpTypeWasPrompted).toBe(false);
    expect(result.changeset).toEqual({
      message: 'Hi',
      packages: ['app'],
      bumpType: 'minor',
      changelogCategoryLabel: 'Features',
    });
  });

  test('a given bump skips the preset question and the exclude choice', async () => {
    selectMock.mockResolvedValueOnce('Fixes');

    const result = await promptAddChangeset(
      {
        packages: ['app'],
        message: 'Hi',
        partialChangeDetails: { bumpType: 'major' },
      },
      { config: mockConfig, changedPackages: undefined },
    );

    expect(selectMock).toHaveBeenCalledTimes(1);
    expect(selectMock.mock.calls[0]?.[0].choices).not.toContainEqual(
      expect.objectContaining({
        name: expect.stringMatching(/^Exclude from changelog/) as unknown,
      }),
    );
    expect(result.bumpTypeWasPrompted).toBe(false);
    expect(result.changeset).toMatchObject({
      bumpType: 'major',
      changelogCategoryLabel: 'Fixes',
    });
  });

  test('a given label leaves only the bump prompt', async () => {
    selectMock.mockResolvedValueOnce('minor');

    const result = await promptAddChangeset(
      {
        packages: ['app'],
        message: 'Hi',
        partialChangeDetails: { changelogCategoryLabel: 'Fixes' },
      },
      { config: mockConfig, changedPackages: undefined },
    );

    expect(selectMock).toHaveBeenCalledTimes(1);
    expect(selectMock.mock.calls[0]?.[0].message).toContain('bump');
    expect(result.bumpTypeWasPrompted).toBe(true);
    expect(result.changeset).toMatchObject({
      bumpType: 'minor',
      changelogCategoryLabel: 'Fixes',
    });
  });

  test('a preset with a bump counts the bump as prompted', async () => {
    selectMock.mockResolvedValueOnce('fix');

    const result = await promptAddChangeset(
      {
        packages: ['app'],
        message: 'Hi',
      },
      { config: mockConfig, changedPackages: undefined },
    );

    expect(selectMock).toHaveBeenCalledTimes(1);
    expect(result.bumpTypeWasPrompted).toBe(true);
    expect(result.askedAnyQuestion).toBe(true);
    expect(result.changeset).toMatchObject({
      bumpType: 'patch',
      changelogCategoryLabel: 'Fixes',
    });
  });

  test('an excluded preset prompts no bump', async () => {
    selectMock.mockResolvedValueOnce('chore');

    const result = await promptAddChangeset(
      {
        packages: ['app'],
        message: 'Hi',
      },
      { config: mockConfig, changedPackages: undefined },
    );

    expect(result.bumpTypeWasPrompted).toBe(false);
    expect(result.changeset).toMatchObject({ excludeFromChangelog: true });
  });

  test('only a missing message is prompted, and trimmed', async () => {
    inputMock.mockResolvedValueOnce('  Hello  ');

    const result = await promptAddChangeset(
      {
        packages: ['app'],
        changeDetails: { bumpType: 'patch', changelogCategoryLabel: 'Fixes' },
      },
      { config: mockConfig, changedPackages: undefined },
    );

    expect(inputMock).toHaveBeenCalledTimes(1);
    expect(selectMock).not.toHaveBeenCalled();
    expect(result.askedAnyQuestion).toBe(true);
    expect(result.bumpTypeWasPrompted).toBe(false);
    expect(result.changeset.message).toBe('Hello');
  });

  test('trims a manually entered label', async () => {
    mockConfig = { ...CONFIG_WITH_PRESETS, changePresets: undefined };
    selectMock.mockImplementationOnce(({ choices }) => {
      const manual = choices.find(
        (choice): choice is { name: string; value: unknown } =>
          typeof choice === 'object' &&
          choice !== null &&
          'name' in choice &&
          choice.name === 'Enter label manually',
      );

      return Promise.resolve(manual?.value);
    });
    inputMock.mockResolvedValueOnce(' Fixes ');

    const result = await promptAddChangeset(
      {
        packages: ['app'],
        message: 'Hi',
        partialChangeDetails: { bumpType: 'patch' },
      },
      { config: mockConfig, changedPackages: undefined },
    );

    expect(result.changeset).toMatchObject({ changelogCategoryLabel: 'Fixes' });
  });

  test('asks for missing packages, grouped around the changed ones', async () => {
    vi.mocked(promptSelectPackages).mockResolvedValueOnce(['app']);

    const result = await promptAddChangeset(
      {
        message: 'Hi',
        changeDetails: { bumpType: 'patch', changelogCategoryLabel: 'Fixes' },
      },
      {
        config: {
          releaseFlows: {
            product: {
              type: 'stable',
              releaseBranch: 'main',
              include: ['app', 'lib'],
            },
          },
        },
        changedPackages: { packageNames: new Set(['app']), baseRef: 'main' },
      },
    );

    expect(vi.mocked(promptSelectPackages)).toHaveBeenCalledOnce();
    expect(vi.mocked(promptSelectPackages)).toHaveBeenCalledWith({
      message: 'Select packages to include in the changeset',
      groups: [
        {
          key: 'changed',
          label: expect.stringMatching(/^Changed since /) as unknown,
          packages: [
            {
              value: 'app',
              name: expect.stringMatching(/^app {2}/) as unknown,
            },
          ],
        },
        { key: 'product', label: 'product', packages: [{ value: 'lib' }] },
      ],
      validate: expect.any(Function) as unknown,
    });
    expect(result.changeset.packages).toEqual(['app']);
    expect(result.askedAnyQuestion).toBe(true);
  });
});
