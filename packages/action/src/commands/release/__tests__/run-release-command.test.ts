import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OutputReleaseResult } from '../../../workflows/output-release/index.js';
import { runReleaseCommand } from '../run-release-command.js';

const mocks = vi.hoisted(() => ({
  writeLine: vi.fn<(text: string) => void>(),
  setExitCode: vi.fn(),
  appendOutputs: vi.fn(),
  appendSummary: vi.fn(),
  copyFile: vi.fn(),
  makeTemporaryDirectory: vi.fn<(parent: string) => string>(
    () => '/runner/vf-output',
  ),
  readJsonFile: vi.fn<(path: string) => unknown>(() => ({
    name: '@versionflow/action',
    version: '1.0.0',
  })),
  createGitClient: vi.fn((options: { cwd: string }) => ({
    client: options.cwd,
  })),
  readInputs: vi.fn<(names: string[]) => Record<string, string>>(() => ({
    mode: 'apply',
    token: 'SECRET-TOKEN',
    'output-repository': 'versionflow/action',
    'source-directory': 'source',
    'package-directory': 'packages/action',
  })),
  runOutputRelease: vi.fn(),
}));

const CONTEXT = {
  eventName: 'push',
  repository: 'acme/widgets',
  serverUrl: 'https://github.test',
  apiUrl: 'https://api.github.test',
  graphqlUrl: 'https://api.github.test/graphql',
  refName: 'main',
  refType: 'branch',
  workspace: '/workspace',
  temporaryDirectory: '/runner',
  eventPath: '/runner/event.json',
  outputPath: '/runner/output',
  summaryPath: '/runner/summary',
};

const RELEASED: OutputReleaseResult = {
  failed: false,
  state: 'release',
  version: '1.0.0',
  sourceCommit: 'a1b2c3',
  messages: ['Released v1.0.0 from a1b2c3.', 'Moved v1 to v1.0.0.'],
  warnings: [],
};

const FAILED: OutputReleaseResult = {
  failed: true,
  state: 'release',
  version: '1.0.0',
  sourceCommit: undefined,
  messages: [
    'The tag @versionflow/action@1.0.0 does not exist in this repository. Run the publish job first.',
  ],
  warnings: [],
};

vi.mock('../../../effects/process/index.js', () => ({
  readActionContext: () => CONTEXT,
  readInputs: mocks.readInputs,
  setExitCode: mocks.setExitCode,
  writeLine: mocks.writeLine,
}));
vi.mock('../../../effects/fs/index.js', () => ({
  appendOutputs: mocks.appendOutputs,
  appendSummary: mocks.appendSummary,
  copyFile: mocks.copyFile,
  makeTemporaryDirectory: mocks.makeTemporaryDirectory,
  readJsonFile: mocks.readJsonFile,
}));
vi.mock('../../../effects/git/index.js', () => ({
  createGitClient: mocks.createGitClient,
}));
vi.mock('../../../workflows/output-release/index.js', () => ({
  runOutputRelease: mocks.runOutputRelease,
}));

describe('runReleaseCommand', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('passes the package, the URLs and the directories to the workflow', async () => {
    mocks.runOutputRelease.mockResolvedValue(RELEASED);

    await runReleaseCommand();

    expect(mocks.readJsonFile).toHaveBeenCalledExactlyOnceWith(
      '/workspace/packages/action/package.json',
    );
    expect(mocks.makeTemporaryDirectory).toHaveBeenCalledExactlyOnceWith(
      '/runner',
    );
    expect(mocks.runOutputRelease).toHaveBeenCalledExactlyOnceWith({
      mode: 'apply',
      packageName: '@versionflow/action',
      version: '1.0.0',
      outputUrl: 'https://github.test/versionflow/action.git',
      sourceRepositoryUrl: 'https://github.test/acme/widgets',
      packageDirectory: '/workspace/source/packages/action',
      outputDirectory: '/runner/vf-output',
      workspace: { client: '/workspace' },
      source: { client: '/workspace/source' },
      output: { client: '/runner/vf-output' },
      copyFile: mocks.copyFile,
    });
  });

  it('gives the token to the output client only', async () => {
    mocks.runOutputRelease.mockResolvedValue(RELEASED);

    await runReleaseCommand();

    expect(mocks.createGitClient.mock.calls).toEqual([
      [
        {
          cwd: '/workspace',
          token: undefined,
          serverUrl: 'https://github.test',
        },
      ],
      [
        {
          cwd: '/workspace/source',
          token: undefined,
          serverUrl: 'https://github.test',
        },
      ],
      [
        {
          cwd: '/runner/vf-output',
          token: 'SECRET-TOKEN',
          serverUrl: 'https://github.test',
        },
      ],
    ]);
  });

  it('prints the messages and writes the outputs and the summary', async () => {
    mocks.runOutputRelease.mockResolvedValue(RELEASED);

    await runReleaseCommand();

    expect(mocks.writeLine.mock.calls.map(([line]) => line)).toStrictEqual([
      'Released v1.0.0 from a1b2c3.',
      'Moved v1 to v1.0.0.',
    ]);
    expect(mocks.appendOutputs).toHaveBeenCalledExactlyOnceWith(
      '/runner/output',
      { state: 'release', version: '1.0.0', 'source-commit': 'a1b2c3' },
    );
    expect(mocks.appendSummary).toHaveBeenCalledExactlyOnceWith(
      '/runner/summary',
      [
        '### Action release: release',
        'Released v1.0.0 from a1b2c3.',
        'Moved v1 to v1.0.0.',
      ].join('\n\n'),
    );
    expect(mocks.setExitCode).not.toHaveBeenCalled();
  });

  it('prints warnings as workflow commands and writes the outputs', async () => {
    mocks.runOutputRelease.mockResolvedValue({
      failed: false,
      state: 'skip',
      version: '0.0.0',
      sourceCommit: undefined,
      messages: [],
      warnings: ['Version 0.0.0 is not a release.'],
    });

    await runReleaseCommand();

    expect(mocks.writeLine.mock.calls.map(([line]) => line)).toStrictEqual([
      '::warning::Version 0.0.0 is not a release.',
    ]);
    expect(mocks.appendOutputs).toHaveBeenCalledExactlyOnceWith(
      '/runner/output',
      { state: 'skip', version: '0.0.0', 'source-commit': '' },
    );
    expect(mocks.appendSummary).toHaveBeenCalledExactlyOnceWith(
      '/runner/summary',
      ['### Action release: skip', 'Version 0.0.0 is not a release.'].join(
        '\n\n',
      ),
    );
    expect(mocks.setExitCode).not.toHaveBeenCalled();
  });

  it('sets exit code 1 for a failed result and for a rejected workflow', async () => {
    mocks.runOutputRelease.mockResolvedValueOnce(FAILED);

    await runReleaseCommand();

    expect(mocks.writeLine.mock.calls.map(([line]) => line)).toStrictEqual([
      'The tag @versionflow/action@1.0.0 does not exist in this repository. Run the publish job first.',
    ]);
    expect(mocks.appendOutputs).toHaveBeenCalledExactlyOnceWith(
      '/runner/output',
      { state: '', version: '1.0.0', 'source-commit': '' },
    );
    expect(mocks.appendSummary).toHaveBeenCalledExactlyOnceWith(
      '/runner/summary',
      [
        '### Action release: failed',
        'The tag @versionflow/action@1.0.0 does not exist in this repository. Run the publish job first.',
      ].join('\n\n'),
    );
    expect(mocks.setExitCode).toHaveBeenCalledExactlyOnceWith(1);

    vi.clearAllMocks();
    mocks.runOutputRelease.mockRejectedValueOnce(
      new Error('fatal: could not read from remote repository'),
    );

    await runReleaseCommand();

    expect(mocks.writeLine.mock.calls.map(([line]) => line)).toStrictEqual([
      'fatal: could not read from remote repository',
    ]);
    expect(mocks.setExitCode).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('ends the run when the temporary directory cannot be made', async () => {
    mocks.makeTemporaryDirectory.mockImplementationOnce(() => {
      throw new Error('The parent directory is not set.');
    });

    await runReleaseCommand();

    expect(mocks.writeLine.mock.calls.map(([line]) => line)).toStrictEqual([
      'The parent directory is not set.',
    ]);
    expect(mocks.setExitCode).toHaveBeenCalledExactlyOnceWith(1);
    expect(mocks.runOutputRelease).not.toHaveBeenCalled();
  });

  it('ends the run when the package has no name and version', async () => {
    mocks.readJsonFile.mockReturnValueOnce({ name: '@versionflow/action' });

    await runReleaseCommand();

    expect(mocks.writeLine.mock.calls.map(([line]) => line)).toStrictEqual([
      '/workspace/packages/action/package.json has no name and version.',
    ]);
    expect(mocks.setExitCode).toHaveBeenCalledExactlyOnceWith(1);
    expect(mocks.runOutputRelease).not.toHaveBeenCalled();
  });

  it('prints every input problem and runs nothing', async () => {
    mocks.readInputs.mockReturnValueOnce({
      mode: 'ship',
      token: '',
      'output-repository': 'action',
      'source-directory': '',
      'package-directory': '',
    });

    await runReleaseCommand();

    expect(mocks.writeLine.mock.calls.map(([line]) => line)).toStrictEqual([
      '`mode` must be `plan` or `apply`, got "ship".',
      '`output-repository` must be `<owner>/<name>`, got "action".',
    ]);
    expect(mocks.setExitCode).toHaveBeenCalledExactlyOnceWith(1);
    expect(mocks.readJsonFile).not.toHaveBeenCalled();
    expect(mocks.runOutputRelease).not.toHaveBeenCalled();
  });

  it('asks for exactly these inputs', async () => {
    mocks.runOutputRelease.mockResolvedValue(RELEASED);

    await runReleaseCommand();

    expect(mocks.readInputs).toHaveBeenCalledExactlyOnceWith([
      'mode',
      'token',
      'output-repository',
      'source-directory',
      'package-directory',
    ]);
  });
});
