import { describe, expect, onTestFinished, test } from 'vitest';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

import type { ReleasePlan } from '../../../shared/types/release.js';
import path from 'node:path';
import { updateFlowStates } from '../update-flow-states.js';
import { createTempDir } from '../../../test-support/create-temp-dir.js';

/**
 * Flow-state paths are derived from `process.cwd()`, so each test runs from a
 * fresh temp directory and restores the original cwd when it finishes.
 */
async function repoWithNoFlowDirectories(): Promise<string> {
  const originalCwd = process.cwd();
  const dir = await createTempDir();

  onTestFinished(() => {
    process.chdir(originalCwd);
  });

  const configDir = path.join(dir, '.versionflow');
  await mkdir(configDir, { recursive: true });
  process.chdir(dir);

  return configDir;
}

const NEW_STATE = { stages: {} };

function planFor(flowStates: ReleasePlan['updatedFlowStates']): ReleasePlan {
  return {
    packagesToRelease: {},
    versionSpecifiersToUpdate: {},
    changesetPathsToRemove: [],
    updatedFlowStates: flowStates,
  };
}

describe('updateFlowStates', () => {
  test('creates the flow directory when it does not exist yet', async () => {
    // `init` writes config.json and nothing else, and `changeset` only creates
    // the directory of the flow it writes into — so the first `version` run
    // routinely meets a flow with no directory on disk.
    const configDir = await repoWithNoFlowDirectories();

    await updateFlowStates(planFor({ beta: NEW_STATE }), {});

    const written = await readFile(
      path.join(configDir, 'beta', 'state.json'),
      'utf-8',
    );

    expect(JSON.parse(written)).toEqual(NEW_STATE);
  });

  test('records an absent state file as having no original content', async () => {
    await repoWithNoFlowDirectories();

    const originalFiles: Record<string, string | undefined> = {};

    await updateFlowStates(planFor({ beta: NEW_STATE }), originalFiles);

    const entries = Object.entries(originalFiles);

    expect(entries).toHaveLength(1);
    expect(entries[0]?.[0]).toMatch(/beta[/\\]state\.json$/);
    expect(entries[0]?.[1]).toBeUndefined();
  });

  test('records the previous content of an existing state file', async () => {
    const configDir = await repoWithNoFlowDirectories();

    await mkdir(path.join(configDir, 'beta'), { recursive: true });
    const previous = '{\n  "stages": {}\n}\n';
    await writeFile(
      path.join(configDir, 'beta', 'state.json'),
      previous,
      'utf-8',
    );

    const originalFiles: Record<string, string | undefined> = {};

    await updateFlowStates(planFor({ beta: NEW_STATE }), originalFiles);

    expect(Object.values(originalFiles)).toEqual([previous]);
  });
});
