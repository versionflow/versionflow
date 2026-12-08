import { execFile } from 'node:child_process';
import { readJsonFile, removeFile } from '../fs/index.js';
import { readEnvironment } from '../process/index.js';
import type { ParseResult } from '../../shared/types/parse-result.js';
import type { CliRunner } from '../../shared/types/cli-runner.js';
import { parsePublishReport } from './parse-publish-report.js';
import { parseVersionReport } from './parse-version-report.js';

/**
 * Runs the CLI in `cwd`. `command` is split on whitespace and executed without
 * a shell, so it takes no quoting. It gets the process environment without
 * `INPUT_TOKEN`.
 */
export function createCliRunner(input: {
  command: string;
  cwd: string;
}): CliRunner {
  const [file = '', ...prefix] = input.command.trim().split(/\s+/);
  const environment = readEnvironment();
  delete environment['INPUT_TOKEN'];
  const run = (args: string[]) =>
    new Promise<{ exitCode: number; stdout: string; output: string }>(
      (resolve) => {
        execFile(
          file,
          [...prefix, ...args],
          // The default buffer limit would kill a long publish part-way.
          { cwd: input.cwd, env: environment, maxBuffer: Infinity },
          (error, stdout, stderr) => {
            const output = stdout + stderr;
            resolve({
              exitCode: !error
                ? 0
                : typeof error.code === 'number'
                  ? error.code
                  : 1,
              stdout,
              // A command that never started has printed nothing.
              output: output || (error?.message ?? ''),
            });
          },
        );
      },
    );

  return {
    async version({ flows }) {
      const result = await run(['version', '--json', ...toFlowArgs(flows)]);
      const report =
        result.exitCode === 0
          ? readReport(
              () => JSON.parse(result.stdout) as unknown,
              parseVersionReport,
            )
          : undefined;
      return report
        ? { ok: true, report }
        : { ok: false, output: result.output };
    },
    async publish({ flows, reportFile }) {
      // A run that writes no report must not return an earlier one.
      removeFile(reportFile);
      const { exitCode, output } = await run([
        'publish',
        '--yes',
        '--report-file',
        reportFile,
        ...toFlowArgs(flows),
      ]);
      const report = readReport(
        () => readJsonFile(reportFile),
        parsePublishReport,
      );
      return { exitCode, report, output };
    },
  };
}

function toFlowArgs(flows: string[] | undefined): string[] {
  return flows ? ['--flows', flows.join(',')] : [];
}

function readReport<T>(
  read: () => unknown,
  parse: (value: unknown) => ParseResult<T>,
): T | undefined {
  let value: unknown;
  try {
    value = read();
  } catch {
    return undefined;
  }
  const result = parse(value);
  return result.ok ? result.value : undefined;
}
