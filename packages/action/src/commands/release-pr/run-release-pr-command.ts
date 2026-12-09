import { parseReleasePrInputs } from '../../domain/inputs/index.js';
import { createCliRunner } from '../../effects/cli/index.js';
import { appendOutputs, appendSummary } from '../../effects/fs/index.js';
import { createGitClient } from '../../effects/git/index.js';
import { createGitHubClient } from '../../effects/github/index.js';
import {
  readActionContext,
  readInputs,
  setExitCode,
  writeLine,
  writeStdout,
} from '../../effects/process/index.js';
import { runReleasePr } from '../../workflows/release-pr/index.js';
import type { ReleasePrResult } from '../../workflows/release-pr/index.js';

const INPUT_NAMES = [
  'token',
  'base-branch',
  'branch',
  'flows',
  'freeze',
  'draft',
  'cut',
  'cli',
  'title',
  'commit-message',
  'body-header',
  'body-footer',
  'labels',
];

/**
 * Runs the `release-pr` action: reads its inputs, prints what happened, writes
 * the outputs and the job summary, and sets exit code 1 when the run failed.
 */
export async function runReleasePrCommand(): Promise<void> {
  const context = readActionContext();
  const inputs = parseReleasePrInputs(readInputs(INPUT_NAMES), context);
  if (!inputs.ok) {
    inputs.problems.forEach(writeLine);
    setExitCode(1);
    return;
  }

  const { token, cli } = inputs.value;
  const { workspace, serverUrl, apiUrl, graphqlUrl, repository } = context;
  try {
    const result = await runReleasePr({
      inputs: inputs.value,
      context: { repository, serverUrl },
      git: createGitClient({ cwd: workspace, token, serverUrl }),
      github: createGitHubClient({ token, apiUrl, graphqlUrl, repository }),
      cli: createCliRunner({
        command: cli,
        cwd: workspace,
        write: writeStdout,
      }),
    });
    result.messages.forEach(writeLine);
    appendOutputs(context.outputPath, toOutputs(result));
    appendSummary(context.summaryPath, renderSummary(result));
    if (result.failed) setExitCode(1);
  } catch (error) {
    writeLine(error instanceof Error ? error.message : String(error));
    setExitCode(1);
  }
}

function toOutputs(result: ReleasePrResult): Record<string, string> {
  return {
    state: result.state ?? '',
    'pull-request-number': result.pullRequest?.number.toString() ?? '',
    'pull-request-url': result.pullRequest?.url ?? '',
    'head-sha': result.headSha ?? '',
    'cut-sha': result.cutSha ?? '',
    'has-releases': String(result.hasReleases),
    packages: JSON.stringify(result.packages),
  };
}

function renderSummary(result: ReleasePrResult): string {
  const { pullRequest, packages } = result;
  return [
    `### Release pull request: ${result.state ?? 'failed'}`,
    ...(result.cliOutput === undefined ? [] : [result.cliOutput]),
    ...result.messages,
    ...(pullRequest ? [pullRequest.url] : []),
    ...(packages.length > 0
      ? [
          [
            '| Package | Current | New |',
            '| --- | --- | --- |',
            ...packages.map(
              ({ name, currentVersion, newVersion }) =>
                `| ${name} | ${currentVersion} | ${newVersion} |`,
            ),
          ].join('\n'),
        ]
      : []),
  ].join('\n\n');
}
