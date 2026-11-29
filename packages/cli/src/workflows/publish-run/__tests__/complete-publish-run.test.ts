import fs from 'node:fs/promises';
import path from 'node:path';
import { assert, beforeEach, describe, expect, test, vi } from 'vitest';

import type { GitTagResult } from '../../../shared/types/git-tags.js';
import type { PublishRun } from '../../../shared/types/publish.js';
import { completePublishRun } from '../complete-publish-run.js';
import { createTempDir } from '../../../test-support/create-temp-dir.js';

const TAG: GitTagResult = {
  name: 'a@1.1.0',
  package: 'a',
  flow: 'main',
  version: '1.1.0',
  commit: 'abc',
  outcome: 'pending',
};

const RUN: PublishRun = {
  branch: 'main',
  plan: {
    packagesToPublish: [
      {
        flow: 'main',
        name: 'a',
        absoluteDirPath: '/repo/a',
        version: '1.1.0',
        tag: 'latest',
        registryUrl: 'http://localhost:4873/',
      },
    ],
    alreadyPublished: [],
  },
  cancelled: false,
  gitTags: [TAG],
};

async function exists(file: string): Promise<boolean> {
  return fs.access(file).then(
    () => true,
    () => false,
  );
}

async function readJson(file: string): Promise<unknown> {
  return JSON.parse(await fs.readFile(file, 'utf-8')) as unknown;
}

describe('completePublishRun', () => {
  let workspaceRoot: string;

  beforeEach(async () => {
    workspaceRoot = await createTempDir();
  });

  test('lets Ctrl-C at a prompt through and writes no report', async () => {
    const cancelled = Object.assign(new Error('closed'), {
      name: 'ExitPromptError',
    });

    await expect(
      completePublishRun({
        run: () => Promise.reject(cancelled),
        failurePrefix: 'Publish failed',
        dryRun: false,
        reportFile: 'report.json',
        getWorkspaceRoot: () => workspaceRoot,
      }),
    ).rejects.toBe(cancelled);
    expect(await exists(path.join(workspaceRoot, 'report.json'))).toBe(false);
  });

  test('turns any other thrown error into a problem and writes no report', async () => {
    await expect(
      completePublishRun({
        run: () => Promise.reject(new Error('registry down')),
        failurePrefix: 'Publish failed',
        dryRun: false,
        reportFile: 'report.json',
        getWorkspaceRoot: () => workspaceRoot,
      }),
    ).resolves.toEqual({
      problem: { message: 'Publish failed: registry down' },
    });
    expect(await exists(path.join(workspaceRoot, 'report.json'))).toBe(false);
  });

  test('a cancelled run (declined confirmation) has no failures', async () => {
    await expect(
      completePublishRun({
        run: () =>
          Promise.resolve({
            branch: 'main',
            plan: { packagesToPublish: [], alreadyPublished: [] },
            cancelled: true,
          }),
        failurePrefix: 'Publish failed',
        dryRun: false,
        reportFile: undefined,
        getWorkspaceRoot: () => workspaceRoot,
      }),
    ).resolves.toEqual({ hasFailures: false });
  });

  test('writes the report relative to the workspace root, not the working directory', async () => {
    await expect(
      completePublishRun({
        run: () => Promise.resolve(RUN),
        failurePrefix: 'Publish failed',
        dryRun: true,
        reportFile: 'out/report.json',
        getWorkspaceRoot: () => workspaceRoot,
      }),
    ).resolves.toEqual({ hasFailures: false });

    expect(await readJson(path.join(workspaceRoot, 'out/report.json'))).toEqual(
      {
        dryRun: true,
        cancelled: false,
        branch: 'main',
        success: true,
        packages: [
          {
            name: 'a',
            flow: 'main',
            version: '1.1.0',
            tag: 'latest',
            registry: 'http://localhost:4873/',
            outcome: 'pending',
          },
        ],
        gitTags: [
          {
            name: 'a@1.1.0',
            package: 'a',
            flow: 'main',
            version: '1.1.0',
            commit: 'abc',
            outcome: 'pending',
          },
        ],
      },
    );
    expect(await exists(path.resolve('out/report.json'))).toBe(false);
  });

  test('writes an absolute report path where it points', async () => {
    const elsewhere = await createTempDir();
    const reportFile = path.join(elsewhere, 'report.json');

    await completePublishRun({
      run: () => Promise.resolve(RUN),
      failurePrefix: 'Publish failed',
      dryRun: false,
      reportFile,
      getWorkspaceRoot: () => workspaceRoot,
    });

    expect(await readJson(reportFile)).toEqual({
      dryRun: false,
      cancelled: false,
      branch: 'main',
      success: true,
      packages: [
        {
          name: 'a',
          flow: 'main',
          version: '1.1.0',
          tag: 'latest',
          registry: 'http://localhost:4873/',
          outcome: 'pending',
        },
      ],
      gitTags: [
        {
          name: 'a@1.1.0',
          package: 'a',
          flow: 'main',
          version: '1.1.0',
          commit: 'abc',
          outcome: 'pending',
        },
      ],
    });
  });

  test('returns a report file that cannot be written with its path and the reason', async () => {
    const outcome = await completePublishRun({
      run: () => Promise.resolve(RUN),
      failurePrefix: 'Publish failed',
      dryRun: true,
      reportFile: '.',
      getWorkspaceRoot: () => workspaceRoot,
    });

    assert('reportWriteFailure' in outcome);
    expect(Object.keys(outcome)).toEqual(['reportWriteFailure']);
    expect(outcome.reportWriteFailure.reportFilePath).toBe(workspaceRoot);
    expect(outcome.reportWriteFailure.reason.slice(0, 6)).toBe('EISDIR');
  });

  test('writes the report, then reports a failed package', async () => {
    const failedRun: PublishRun = {
      ...RUN,
      results: {
        published: [],
        failed: [{ flow: 'main', name: 'a', version: '1.1.0', error: 'E403' }],
        skipped: [],
      },
      gitTags: [],
    };

    await expect(
      completePublishRun({
        run: () => Promise.resolve(failedRun),
        failurePrefix: 'Publish failed',
        dryRun: false,
        reportFile: 'report.json',
        getWorkspaceRoot: () => workspaceRoot,
      }),
    ).resolves.toEqual({ hasFailures: true });
    expect(await readJson(path.join(workspaceRoot, 'report.json'))).toEqual({
      dryRun: false,
      cancelled: false,
      branch: 'main',
      success: false,
      packages: [
        {
          name: 'a',
          flow: 'main',
          version: '1.1.0',
          tag: 'latest',
          registry: 'http://localhost:4873/',
          outcome: 'failed',
          error: 'E403',
        },
      ],
      gitTags: [],
    });
  });

  test('writes the report, then reports a failed git tag', async () => {
    const failedRun: PublishRun = {
      ...RUN,
      results: {
        published: [
          { flow: 'main', name: 'a', version: '1.1.0', tag: 'latest' },
        ],
        failed: [],
        skipped: [],
      },
      gitTags: [{ ...TAG, outcome: 'failed', error: 'locked' }],
    };

    await expect(
      completePublishRun({
        run: () => Promise.resolve(failedRun),
        failurePrefix: 'Publish failed',
        dryRun: false,
        reportFile: 'report.json',
        getWorkspaceRoot: () => workspaceRoot,
      }),
    ).resolves.toEqual({ hasFailures: true });
    expect(await readJson(path.join(workspaceRoot, 'report.json'))).toEqual({
      dryRun: false,
      cancelled: false,
      branch: 'main',
      success: false,
      packages: [
        {
          name: 'a',
          flow: 'main',
          version: '1.1.0',
          tag: 'latest',
          registry: 'http://localhost:4873/',
          outcome: 'published',
        },
      ],
      gitTags: [
        {
          name: 'a@1.1.0',
          package: 'a',
          flow: 'main',
          version: '1.1.0',
          commit: 'abc',
          outcome: 'failed',
          error: 'locked',
        },
      ],
    });
  });
  describe('reads the workspace root only to resolve a relative report path', () => {
    test('after the run, and lets a root that cannot be read propagate', async () => {
      const cwdGone = new Error('ENOENT: process.cwd failed');
      const runMock = vi.fn(() => Promise.resolve(RUN));
      const getWorkspaceRoot = vi.fn((): string => {
        throw cwdGone;
      });

      await expect(
        completePublishRun({
          run: runMock,
          failurePrefix: 'Publish failed',
          dryRun: true,
          reportFile: 'report.json',
          getWorkspaceRoot,
        }),
      ).rejects.toBe(cwdGone);

      expect(getWorkspaceRoot).toHaveBeenCalledOnce();
      expect(runMock.mock.invocationCallOrder[0]).toBeLessThan(
        getWorkspaceRoot.mock.invocationCallOrder[0] ?? 0,
      );
    });

    test('not for an absolute report path', async () => {
      const getWorkspaceRoot = vi.fn(() => workspaceRoot);
      const reportFile = path.join(workspaceRoot, 'report.json');

      await expect(
        completePublishRun({
          run: () => Promise.resolve(RUN),
          failurePrefix: 'Publish failed',
          dryRun: true,
          reportFile,
          getWorkspaceRoot,
        }),
      ).resolves.toEqual({ hasFailures: false });

      expect(getWorkspaceRoot).not.toHaveBeenCalled();
      expect(await readJson(reportFile)).toEqual({
        dryRun: true,
        cancelled: false,
        branch: 'main',
        success: true,
        packages: [
          {
            name: 'a',
            flow: 'main',
            version: '1.1.0',
            tag: 'latest',
            registry: 'http://localhost:4873/',
            outcome: 'pending',
          },
        ],
        gitTags: [
          {
            name: 'a@1.1.0',
            package: 'a',
            flow: 'main',
            version: '1.1.0',
            commit: 'abc',
            outcome: 'pending',
          },
        ],
      });
    });

    test('not without a report file', async () => {
      const getWorkspaceRoot = vi.fn(() => workspaceRoot);

      await expect(
        completePublishRun({
          run: () => Promise.resolve(RUN),
          failurePrefix: 'Publish failed',
          dryRun: true,
          reportFile: undefined,
          getWorkspaceRoot,
        }),
      ).resolves.toEqual({ hasFailures: false });

      expect(getWorkspaceRoot).not.toHaveBeenCalled();
    });

    test('not when the run throws', async () => {
      const getWorkspaceRoot = vi.fn(() => workspaceRoot);

      await expect(
        completePublishRun({
          run: () => Promise.reject(new Error('registry down')),
          failurePrefix: 'Publish failed',
          dryRun: false,
          reportFile: 'report.json',
          getWorkspaceRoot,
        }),
      ).resolves.toEqual({
        problem: { message: 'Publish failed: registry down' },
      });

      expect(getWorkspaceRoot).not.toHaveBeenCalled();
    });
  });
});
