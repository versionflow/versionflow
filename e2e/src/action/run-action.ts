import { createRequire } from 'node:module';
import path from 'node:path';

import { runInRunner } from './run-in-runner.js';

const require = createRequire(import.meta.url);
const ACTION_DIST = path.join(
  path.dirname(require.resolve('@versionflow/action/package.json')),
  'dist',
);

/**
 * Runs a built action entry file in `cwd`, which is also its workspace, as a
 * runner of the repository `acme/widgets` would: `inputs` become `INPUT_*`
 * variables, `event` the payload file, and `env` is merged over the rest. Git
 * reads no global or system config. Resolves with the exit code, the outputs
 * the action wrote and everything it printed.
 */
export async function runAction(
  entry: 'release-pr' | 'publish' | 'release',
  input: {
    cwd: string;
    inputs: Record<string, string>;
    env: Record<string, string>;
    event?: unknown;
  },
): Promise<{
  exitCode: number;
  outputs: Record<string, string>;
  stdout: string;
}> {
  return runInRunner({
    command: process.execPath,
    args: [path.join(ACTION_DIST, `${entry}.mjs`)],
    cwd: input.cwd,
    event: input.event,
    env: {
      ...Object.fromEntries(
        Object.entries(input.inputs).map(([name, value]) => [
          `INPUT_${name.toUpperCase().replaceAll('-', '_')}`,
          value,
        ]),
      ),
      ...input.env,
    },
  });
}
