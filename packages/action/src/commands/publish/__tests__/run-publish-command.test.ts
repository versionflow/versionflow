import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublishResult } from '../../../workflows/publish/index.js';
import { runPublishCommand } from '../run-publish-command.js';

const mocks = vi.hoisted(() => ({
  writeLine: vi.fn<(text: string) => void>(),
  writeStdout: vi.fn(),
  setExitCode: vi.fn(),
  appendSummary: vi.fn(),
  createCliRunner: vi.fn(),
  readInputs: vi.fn<(names: string[]) => Record<string, string>>(() => ({
    token: 'SECRET-TOKEN',
    cli: 'versionflow',
  })),
  runPublish: vi.fn(),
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

const FAILED: PublishResult = {
  failed: true,
  messages: ['The CLI wrote no publish report that can be read.'],
  cliOutput: 'Registry refused.\n',
  published: false,
  publishedPackages: [],
  pushedTags: [],
  publishedCommit: 'a1b2c3',
  releaseCommit: undefined,
  cutCommit: undefined,
  treesMatch: undefined,
  pullRequestNumber: undefined,
  reportFile: undefined,
};

vi.mock('../../../effects/process/index.js', () => ({
  readActionContext: () => CONTEXT,
  readEventPayload: vi.fn(),
  readInputs: mocks.readInputs,
  setExitCode: mocks.setExitCode,
  writeLine: mocks.writeLine,
  writeStdout: mocks.writeStdout,
}));
vi.mock('../../../effects/fs/index.js', () => ({
  appendOutputs: vi.fn(),
  appendSummary: mocks.appendSummary,
}));
vi.mock('../../../effects/git/index.js', () => ({ createGitClient: vi.fn() }));
vi.mock('../../../effects/github/index.js', () => ({
  createGitHubClient: vi.fn(),
}));
vi.mock('../../../effects/cli/index.js', () => ({
  createCliRunner: mocks.createCliRunner,
}));
vi.mock('../../../workflows/publish/index.js', () => ({
  runPublish: mocks.runPublish,
}));

describe('runPublishCommand', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('hands the CLI runner stdout for the live output', async () => {
    mocks.runPublish.mockResolvedValue(FAILED);

    await runPublishCommand();

    expect(mocks.createCliRunner).toHaveBeenCalledExactlyOnceWith({
      command: 'versionflow',
      cwd: '/workspace',
      write: mocks.writeStdout,
    });
  });

  it('keeps the output of a failed CLI out of the log and in the summary', async () => {
    mocks.runPublish.mockResolvedValue(FAILED);

    await runPublishCommand();

    expect(mocks.writeLine.mock.calls.map(([line]) => line)).toStrictEqual([
      'The CLI wrote no publish report that can be read.',
    ]);
    expect(mocks.appendSummary).toHaveBeenCalledExactlyOnceWith(
      '/runner/summary',
      [
        '### Publish: failed',
        'Registry refused.\n',
        'The CLI wrote no publish report that can be read.',
      ].join('\n\n'),
    );
    expect(mocks.setExitCode).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('asks for exactly the inputs its action definition declares', async () => {
    mocks.runPublish.mockResolvedValue(FAILED);
    const definition = readFileSync(
      new URL('../../../../publish/action.yml', import.meta.url),
      'utf8',
    );
    const declared = [
      ...(/^inputs:\n((?: {2}.*\n|\n)*)/m.exec(definition)?.[1] ?? '').matchAll(
        /^ {2}([a-z-]+):$/gm,
      ),
    ].map(([, name]) => name);

    await runPublishCommand();

    const [asked = []] = mocks.readInputs.mock.calls[0] ?? [];
    expect([...asked].sort()).toEqual([...declared].sort());
  });
});
