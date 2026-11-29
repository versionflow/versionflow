import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { beforeEach, describe, expect, test, vi } from 'vitest';

import { stripAnsi } from '../../../test-support/strip-ansi.js';
import type { PackagesState } from '../../../shared/types/packages-state.js';
import type { VersionflowConfig } from '@versionflow/config';
import { readAndValidateChangesets } from '../read-and-validate-changesets.js';
import { createTempDir } from '../../../test-support/create-temp-dir.js';

const CONFIG: VersionflowConfig = {
  releaseFlows: {
    stable: { type: 'stable', include: ['app'], releaseBranch: 'main' },
  },
};

const PACKAGES_STATE: PackagesState = {
  app: {
    packageJson: { name: 'app', version: '1.0.0' },
    dependencies: {},
    absoluteDirPath: '/repo/packages/app',
  },
};

const VALID =
  '---\nbumpType: minor\nchangelogCategoryLabel: Feature\npackages:\n  - app\n---\n\nAdd a feature\n';
const NO_FRONT_MATTER = 'no front matter';
const UNKNOWN_PACKAGE =
  '---\nbumpType: minor\nchangelogCategoryLabel: Feature\npackages:\n  - ghost\n---\n\nAdd a feature\n';
const HUGE_BUMP = '---\nbumpType: huge\npackages: [app]\n---\n\nBroken\n';

let root: string;

beforeEach(async () => {
  root = await createTempDir();
});

/**
 * Write each file under `<root>/stable/` (the flow name is the changeset's
 * directory name); `null` makes a directory instead. Returns the absolute
 * paths in the order given.
 */
async function files(entries: Record<string, string | null>) {
  const flowDirectory = path.join(root, 'stable');
  await mkdir(flowDirectory, { recursive: true });

  const paths: string[] = [];
  for (const [name, content] of Object.entries(entries)) {
    const filePath = path.join(flowDirectory, name);
    if (content === null) {
      await mkdir(filePath);
    } else {
      await writeFile(filePath, content);
    }
    paths.push(filePath);
  }
  return paths;
}

function validChangeset(absoluteFilePath: string) {
  return {
    bumpType: 'minor',
    changelogCategoryLabel: 'Feature',
    packages: ['app'],
    message: 'Add a feature',
    absoluteFilePath,
  };
}

describe('readAndValidateChangesets', () => {
  test('returns a valid changeset with its message and path, reading the workspace once for it', async () => {
    const [a = ''] = await files({ 'a.md': VALID });
    const readPackages = vi.fn(() => Promise.resolve(PACKAGES_STATE));

    const result = await readAndValidateChangesets(CONFIG, readPackages, [a]);

    expect(result).toStrictEqual({
      changesets: [validChangeset(a)],
      validationErrorsByFile: { [a]: [] },
    });
    expect(readPackages).toHaveBeenCalledOnce();
  });

  test('a parse problem skips the schema check and the workspace read', async () => {
    const [a = ''] = await files({ 'a.md': NO_FRONT_MATTER });
    const readPackages = vi.fn(() => Promise.resolve(PACKAGES_STATE));

    const result = await readAndValidateChangesets(CONFIG, readPackages, [a]);

    expect(result).toStrictEqual({
      changesets: [],
      validationErrorsByFile: {
        [a]: [
          {
            message:
              'Invalid changeset file format. Expected a markdown file with a YAML front matter',
          },
        ],
      },
    });
    expect(readPackages).not.toHaveBeenCalled();
  });

  test('a schema problem skips the workspace read', async () => {
    const [a = ''] = await files({ 'a.md': HUGE_BUMP });
    const readPackages = vi.fn(() => Promise.resolve(PACKAGES_STATE));

    const result = await readAndValidateChangesets(CONFIG, readPackages, [a]);

    expect(result.changesets).toStrictEqual([]);
    expect(result.validationErrorsByFile).toStrictEqual({
      [a]: [
        {
          message: 'Must be one of the following: "patch", "minor", "major"',
          location: { kind: 'json', value: 'bumpType' },
        },
      ],
    });
    expect(readPackages).not.toHaveBeenCalled();
  });

  test('a package problem records it for that file, drops the changeset and reads the workspace once', async () => {
    const [a = ''] = await files({ 'a.md': UNKNOWN_PACKAGE });
    const readPackages = vi.fn(() => Promise.resolve(PACKAGES_STATE));

    const result = await readAndValidateChangesets(CONFIG, readPackages, [a]);

    expect(result.changesets).toStrictEqual([]);
    expect(Object.keys(result.validationErrorsByFile)).toEqual([a]);
    expect(
      result.validationErrorsByFile[a]?.map((problem) => ({
        ...problem,
        message: stripAnsi(problem.message),
      })),
    ).toStrictEqual([
      {
        message: 'Package "ghost" does not exist in the workspace.',
        location: { kind: 'json', value: 'packages' },
      },
    ]);
    expect(readPackages).toHaveBeenCalledOnce();
  });

  test("a file that cannot be read becomes that file's problem, and the next file is still checked", async () => {
    const paths = await files({ 'a.md': null, 'b.md': VALID });
    const [a = '', b = ''] = paths;
    const readPackages = vi.fn(() => Promise.resolve(PACKAGES_STATE));

    const result = await readAndValidateChangesets(CONFIG, readPackages, paths);

    expect(Object.keys(result.validationErrorsByFile)).toEqual(paths);
    expect(result.validationErrorsByFile[a]).toStrictEqual([
      { message: 'EISDIR: illegal operation on a directory, read' },
    ]);
    expect(result.changesets).toStrictEqual([validChangeset(b)]);
  });

  test("a rejected workspace read becomes that file's problem, and the next file reads again", async () => {
    const paths = await files({ 'a.md': VALID, 'b.md': VALID });
    const [a = '', b = ''] = paths;
    const readPackages = vi
      .fn(() => Promise.resolve(PACKAGES_STATE))
      .mockRejectedValueOnce(new Error('no name'));

    const result = await readAndValidateChangesets(CONFIG, readPackages, paths);

    expect(result.validationErrorsByFile).toStrictEqual({
      [a]: [{ message: 'no name' }],
      [b]: [],
    });
    expect(result.changesets).toStrictEqual([validChangeset(b)]);
    expect(readPackages).toHaveBeenCalledTimes(2);
  });

  test('a rejection that is not an Error propagates', async () => {
    const paths = await files({ 'a.md': VALID, 'b.md': VALID });
    const readPackages = vi
      .fn(() => Promise.resolve(PACKAGES_STATE))
      .mockRejectedValueOnce('boom');

    await expect(
      readAndValidateChangesets(CONFIG, readPackages, paths),
    ).rejects.toBe('boom');
    expect(readPackages).toHaveBeenCalledOnce();
  });

  test('every path gets an entry, in the order given, problems or not', async () => {
    const paths = await files({
      'c.md': VALID,
      'a.md': NO_FRONT_MATTER,
      'b.md': HUGE_BUMP,
    });
    const readPackages = vi.fn(() => Promise.resolve(PACKAGES_STATE));

    const result = await readAndValidateChangesets(CONFIG, readPackages, paths);

    expect(Object.keys(result.validationErrorsByFile)).toEqual(paths);
  });
});
