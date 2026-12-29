import path from 'node:path';
import { z } from 'zod';
import { parseReleaseInputs } from '../../domain/inputs/index.js';
import {
  appendOutputs,
  appendSummary,
  copyFile,
  makeTemporaryDirectory,
  readJsonFile,
} from '../../effects/fs/index.js';
import { createGitClient } from '../../effects/git/index.js';
import {
  readActionContext,
  readInputs,
  setExitCode,
  writeLine,
} from '../../effects/process/index.js';
import { runOutputRelease } from '../../workflows/output-release/index.js';
import type { OutputReleaseResult } from '../../workflows/output-release/index.js';

const INPUT_NAMES = [
  'mode',
  'token',
  'output-repository',
  'source-directory',
  'package-directory',
];

const manifestSchema = z.object({ name: z.string(), version: z.string() });

/**
 * Runs the `release` entry: reads its inputs and the `package.json` of the
 * package directory, releases that version to the output repository (or only
 * plans it), prints what happened, writes the outputs and the job summary, and
 * sets exit code 1 when the run failed.
 */
export async function runReleaseCommand(): Promise<void> {
  const context = readActionContext();
  const inputs = parseReleaseInputs(readInputs(INPUT_NAMES));
  if (!inputs.ok) {
    inputs.problems.forEach(writeLine);
    setExitCode(1);
    return;
  }

  const { mode, token, outputRepository, sourceDirectory, packageDirectory } =
    inputs.value;
  const { workspace, serverUrl, repository } = context;
  try {
    const manifestPath = path.join(workspace, packageDirectory, 'package.json');
    const manifest = manifestSchema.safeParse(readJsonFile(manifestPath));
    if (!manifest.success) {
      writeLine(`${manifestPath} has no name and version.`);
      setExitCode(1);
      return;
    }

    const sourcePath = path.join(workspace, sourceDirectory);
    const outputDirectory = makeTemporaryDirectory(context.temporaryDirectory);
    const result = await runOutputRelease({
      mode,
      packageName: manifest.data.name,
      version: manifest.data.version,
      outputUrl: `${serverUrl}/${outputRepository}.git`,
      sourceRepositoryUrl: `${serverUrl}/${repository}`,
      packageDirectory: path.join(sourcePath, packageDirectory),
      outputDirectory,
      workspace: createGitClient({
        cwd: workspace,
        token: undefined,
        serverUrl,
      }),
      source: createGitClient({ cwd: sourcePath, token: undefined, serverUrl }),
      output: createGitClient({ cwd: outputDirectory, token, serverUrl }),
      copyFile,
    });
    result.warnings.forEach((warning) => {
      writeLine(`::warning::${warning}`);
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

function toOutputs(result: OutputReleaseResult): Record<string, string> {
  return {
    state: result.failed ? '' : (result.state ?? ''),
    version: result.version,
    'source-commit': result.sourceCommit ?? '',
  };
}

function renderSummary(result: OutputReleaseResult): string {
  return [
    `### Action release: ${result.failed ? 'failed' : (result.state ?? 'failed')}`,
    ...result.warnings,
    ...result.messages,
  ].join('\n\n');
}
