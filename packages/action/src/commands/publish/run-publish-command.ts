import path from 'node:path';
import { parsePublishInputs } from '../../domain/inputs/index.js';
import { createCliRunner } from '../../effects/cli/index.js';
import { appendOutputs, appendSummary } from '../../effects/fs/index.js';
import { createGitClient } from '../../effects/git/index.js';
import { createGitHubClient } from '../../effects/github/index.js';
import {
  readActionContext,
  readEventPayload,
  readInputs,
  setExitCode,
  writeLine,
  writeStdout,
} from '../../effects/process/index.js';
import { runPublish } from '../../workflows/publish/index.js';
import type { PublishResult } from '../../workflows/publish/index.js';
import { parsePublishEvent } from './parse-publish-event.js';

const INPUT_NAMES = [
  'token',
  'base-branch',
  'branch',
  'flows',
  'cli',
  'publish-from',
  'push-tags',
];
const REPORT_FILE_NAME = 'versionflow-publish-report.json';

/**
 * Runs the `publish` action: reads its inputs and the event, prints what
 * happened, writes the outputs and the job summary, and sets exit code 1 when
 * the run failed.
 */
export async function runPublishCommand(): Promise<void> {
  const context = readActionContext();
  const {
    eventName,
    refName,
    refType,
    workspace,
    serverUrl,
    apiUrl,
    graphqlUrl,
  } = context;
  try {
    const event = parsePublishEvent(
      eventName,
      eventName === 'pull_request_target'
        ? readEventPayload(context.eventPath)
        : undefined,
    );
    if (!event.ok) {
      event.problems.forEach(writeLine);
      setExitCode(1);
      return;
    }
    const inputs = parsePublishInputs(readInputs(INPUT_NAMES), {
      refName,
      refType,
      pullRequestBase:
        event.value.name === 'pull_request_target'
          ? event.value.baseRef
          : undefined,
    });
    if (!inputs.ok) {
      inputs.problems.forEach(writeLine);
      setExitCode(1);
      return;
    }

    const { token, cli } = inputs.value;
    const result = await runPublish({
      inputs: inputs.value,
      event: event.value,
      reportFile: path.join(
        context.temporaryDirectory || workspace,
        REPORT_FILE_NAME,
      ),
      git: createGitClient({ cwd: workspace, token, serverUrl }),
      github: createGitHubClient({
        token,
        apiUrl,
        graphqlUrl,
        repository: context.repository,
      }),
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

function toOutputs(result: PublishResult): Record<string, string> {
  return {
    published: String(result.published),
    'published-packages': JSON.stringify(result.publishedPackages),
    tags: JSON.stringify(result.pushedTags),
    'release-commit': result.releaseCommit ?? '',
    'cut-commit': result.cutCommit ?? '',
    'published-commit': result.publishedCommit ?? '',
    'trees-match': result.treesMatch?.toString() ?? '',
    'pull-request-number': result.pullRequestNumber?.toString() ?? '',
    'report-file': result.reportFile ?? '',
  };
}

function renderSummary(result: PublishResult): string {
  const state = result.failed
    ? 'failed'
    : result.published
      ? 'published'
      : 'nothing to publish';
  return [
    `### Publish: ${state}`,
    ...(result.cliOutput === undefined ? [] : [result.cliOutput]),
    ...result.messages,
  ].join('\n\n');
}
