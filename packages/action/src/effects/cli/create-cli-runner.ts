import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readJsonFile, removeFile } from '../fs/index.js';
import { readEnvironment } from '../process/index.js';
import type { ParseResult } from '../../shared/types/parse-result.js';
import type { CliRunner } from '../../shared/types/cli-runner.js';
import { parsePublishReport } from './parse-publish-report.js';
import { parseVersionReport } from './parse-version-report.js';

/**
 * Runs the CLI in `cwd`. `command` is split on whitespace and executed without
 * a shell, so it takes no quoting. It gets the process environment without
 * `INPUT_TOKEN`. `write` receives what the CLI prints for the job log: the
 * output of `publish` as it arrives and that of a `version` that returned no
 * report, each inside a log group and a `::stop-commands::` block with a fresh
 * token, so that no line of it is a runner command.
 */
export function createCliRunner(input: {
  command: string;
  cwd: string;
  write: (text: string) => void;
}): CliRunner {
  const [file = '', ...prefix] = input.command.trim().split(/\s+/);
  const environment = readEnvironment();
  delete environment['INPUT_TOKEN'];
  const run = (args: string[], print?: (text: string) => void) =>
    new Promise<{ exitCode: number; stdout: string; output: string }>(
      (resolve) => {
        let stdout = '';
        let stderr = '';
        const child = spawn(file, [...prefix, ...args], {
          cwd: input.cwd,
          env: environment,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        // A decoding stream keeps a character split across chunks whole.
        child.stdout.setEncoding('utf8');
        child.stderr.setEncoding('utf8');
        child.stdout.on('data', (text: string) => {
          stdout += text;
          print?.(text);
        });
        child.stderr.on('data', (text: string) => {
          stderr += text;
          print?.(text);
        });
        // Emitted when the command could not be started; it printed nothing.
        child.on('error', (error) => {
          print?.(error.message);
          resolve({ exitCode: 1, stdout, output: error.message });
        });
        child.on('close', (code) => {
          resolve({ exitCode: code ?? 1, stdout, output: stdout + stderr });
        });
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
      if (report) return { ok: true, report };
      await printFramed(input.write, 'versionflow version', (print) => {
        print(result.output);
        return Promise.resolve();
      });
      return { ok: false, output: result.output };
    },
    async publish({ flows, reportFile }) {
      // A run that writes no report must not return an earlier one.
      removeFile(reportFile);
      const { exitCode, output } = await printFramed(
        input.write,
        'versionflow publish',
        (print) =>
          run(
            [
              'publish',
              '--yes',
              '--report-file',
              reportFile,
              ...toFlowArgs(flows),
            ],
            print,
          ),
      );
      const report = readReport(
        () => readJsonFile(reportFile),
        parsePublishReport,
      );
      return { exitCode, report, output };
    },
  };
}

/**
 * Writes the opening lines of a log group named `title` that runner commands
 * cannot reach, passes `body` a `print` that writes inside it, and writes the
 * closing lines on a line of their own once `body` settles, also when it
 * rejects.
 */
async function printFramed<T>(
  write: (text: string) => void,
  title: string,
  body: (print: (text: string) => void) => Promise<T>,
): Promise<T> {
  const token = randomUUID();
  // The opening lines end with a newline.
  let lastText = '\n';
  write(`::group::${title}\n::stop-commands::${token}\n`);
  try {
    return await body((text) => {
      if (text === '') return;
      write(text);
      lastText = text;
    });
  } finally {
    write(`${lastText.endsWith('\n') ? '' : '\n'}::${token}::\n::endgroup::\n`);
  }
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
