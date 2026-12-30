import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReleasePrResult } from '../../../workflows/release-pr/index.js';
import { runReleasePrCommand } from '../run-release-pr-command.js';

const mocks = vi.hoisted(() => ({
  writeLine: vi.fn(),
  writeStdout: vi.fn(),
  setExitCode: vi.fn(),
  appendSummary: vi.fn(),
  createCliRunner: vi.fn(),
  readInputs: vi.fn<(names: string[]) => Record<string, string>>(() => ({
    token: 'SECRET-TOKEN',
    cli: 'versionflow',
  })),
  runReleasePr: vi.fn(),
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

const FAILED: ReleasePrResult = {
  state: undefined,
  failed: true,
  messages: [],
  cliOutput: 'No config file.\n',
  pullRequest: undefined,
  headSha: undefined,
  cutSha: undefined,
  hasReleases: false,
  packages: [],
};

vi.mock('../../../effects/process/index.js', () => ({
  readActionContext: () => CONTEXT,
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
vi.mock('../../../workflows/release-pr/index.js', () => ({
  runReleasePr: mocks.runReleasePr,
}));

describe('runReleasePrCommand', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps the output of a failed version out of the log and in the summary', async () => {
    mocks.runReleasePr.mockResolvedValue(FAILED);

    await runReleasePrCommand();

    expect(mocks.createCliRunner).toHaveBeenCalledExactlyOnceWith({
      command: 'versionflow',
      cwd: '/workspace',
      write: mocks.writeStdout,
    });
    expect(mocks.writeLine).not.toHaveBeenCalled();
    expect(mocks.appendSummary).toHaveBeenCalledExactlyOnceWith(
      '/runner/summary',
      ['### Release pull request: failed', 'No config file.\n'].join('\n\n'),
    );
    expect(mocks.setExitCode).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('asks for exactly the inputs its action definition declares', async () => {
    mocks.runReleasePr.mockResolvedValue(FAILED);
    const definition = readFileSync(
      new URL('../../../../release-pr/action.yml', import.meta.url),
      'utf8',
    );
    const declared = [
      ...(/^inputs:\n((?: {2}.*\n|\n)*)/m.exec(definition)?.[1] ?? '').matchAll(
        /^ {2}([a-z-]+):$/gm,
      ),
    ].map(([, name]) => name);

    await runReleasePrCommand();

    const [asked = []] = mocks.readInputs.mock.calls[0] ?? [];
    expect([...asked].sort()).toEqual([...declared].sort());
  });
});
