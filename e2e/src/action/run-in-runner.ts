import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

/** Variables of the surrounding shell or CI job that would change a run. */
const INHERITED_VARIABLE = /^(npm_config_|yarn_|github_|input_|runner_|git_)/i;
const OUTPUT_BLOCK = /^(.+?)<<(.+)\n([\s\S]*?)\n\2$/gm;

/**
 * Runs `command` with `args` in `cwd`, which is also its workspace, as a step
 * of a runner of the repository `acme/widgets` would: `event` becomes the
 * payload file, and `env` is merged over the runner variables. Git reads no
 * global or system config. Resolves with the exit code, the outputs the step
 * wrote and everything it printed.
 */
export async function runInRunner(input: {
  command: string;
  args: string[];
  cwd: string;
  env: Record<string, string>;
  event?: unknown;
}): Promise<{
  exitCode: number;
  outputs: Record<string, string>;
  stdout: string;
}> {
  const runner = await mkdtemp(path.join(os.tmpdir(), 'vf-e2e-runner-'));
  try {
    const outputPath = path.join(runner, 'output');
    const eventPath = path.join(runner, 'event.json');
    await writeFile(outputPath, '');
    await writeFile(eventPath, JSON.stringify(input.event ?? {}));

    const env = {
      ...Object.fromEntries(
        Object.entries(process.env).filter(
          ([name]) => !INHERITED_VARIABLE.test(name),
        ),
      ),
      FORCE_COLOR: '0',
      NO_COLOR: '1',
      CI: '1',
      GIT_CONFIG_GLOBAL: os.devNull,
      GIT_CONFIG_NOSYSTEM: '1',
      GITHUB_REPOSITORY: 'acme/widgets',
      GITHUB_REF_TYPE: 'branch',
      GITHUB_SERVER_URL: 'https://github.test',
      GITHUB_GRAPHQL_URL: `${input.env['GITHUB_API_URL'] ?? ''}/graphql`,
      GITHUB_WORKSPACE: input.cwd,
      GITHUB_EVENT_PATH: eventPath,
      GITHUB_OUTPUT: outputPath,
      GITHUB_STEP_SUMMARY: path.join(runner, 'summary'),
      RUNNER_TEMP: runner,
      ...input.env,
    };

    const { exitCode, stdout } = await new Promise<{
      exitCode: number;
      stdout: string;
    }>((resolve, reject) => {
      const child = spawn(input.command, input.args, {
        cwd: input.cwd,
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let printed = '';
      child.stdout.on('data', (chunk: Buffer) => (printed += chunk.toString()));
      child.stderr.on('data', (chunk: Buffer) => (printed += chunk.toString()));
      child.on('error', reject);
      child.on('close', (code) => {
        resolve({ exitCode: code ?? 1, stdout: printed });
      });
    });

    const written = await readFile(outputPath, 'utf8');
    const outputs = Object.fromEntries(
      [...written.matchAll(OUTPUT_BLOCK)].map(([, name, , value]) => [
        name ?? '',
        value ?? '',
      ]),
    );
    return { exitCode, outputs, stdout };
  } finally {
    await rm(runner, { recursive: true, force: true });
  }
}
