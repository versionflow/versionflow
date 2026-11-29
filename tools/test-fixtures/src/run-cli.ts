import { createRequire } from 'node:module';
import path from 'node:path';
import { spawn } from 'node:child_process';

const require = createRequire(import.meta.url);

/**
 * Absolute path to the built CLI entry point. Resolved through the package's
 * own `exports` map rather than a relative path, so it survives directory
 * moves and matches what an installed consumer would execute.
 */
export const CLI_ENTRY = path.join(
  path.dirname(require.resolve('@versionflow/cli/package.json')),
  'dist/index.js',
);

export type RunCliOptions = {
  cwd: string;
  /**
   * Merged over the defaults below. `undefined` removes a variable, e.g.
   * `FORCE_COLOR: undefined` to let the CLI sniff color support itself.
   */
  env?: Record<string, string | undefined>;
  timeoutMs?: number;
};

export type StartCliOptions = RunCliOptions & {
  /**
   * Start the CLI as the leader of a new process group, so `signalGroup` can
   * reach it and everything it spawns at once — what Ctrl-C in a terminal
   * does. Without it the CLI shares the test runner's group.
   */
  ownProcessGroup?: boolean;
};

export type CliResult = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

/** A CLI run still in progress, for tests that act on it while it runs. */
export type RunningCli = {
  pid: number;
  /**
   * Send `signal` to the CLI process alone, not to anything it spawned. Does
   * nothing once the CLI has exited.
   */
  signal(signal: NodeJS.Signals): void;
  /**
   * Send `signal` to the CLI's whole process group, as a terminal does on
   * Ctrl-C. Needs `ownProcessGroup`.
   */
  signalGroup(signal: NodeJS.Signals): void;
  /**
   * Resolves with the exit code as soon as the CLI process exits, while
   * anything it spawned may still hold its output streams open.
   */
  exited: Promise<number>;
  /**
   * Settles as `runCli` does: once the CLI has exited and its output streams
   * have closed.
   */
  result: Promise<CliResult>;
};

/**
 * Spawn the built CLI against a fixture directory and return at once. The
 * result never rejects on a non-zero exit — the exit code is part of what
 * tests assert on.
 */
export function startCli(
  args: string[],
  {
    cwd,
    env = {},
    timeoutMs = 60_000,
    ownProcessGroup = false,
  }: StartCliOptions,
): RunningCli {
  // Scrub npm_config_* and YARN_* from the inherited shell environment. npm's env
  // config outranks a fixture's .npmrc, so a contributor's own
  // npm_config_registry / npm_config_cache / npm_config_userconfig would
  // otherwise leak into the child and silently redirect `npm publish` /
  // `npm view` calls away from the fixture registry — making suite
  // hermeticity depend on whose machine it runs on. `YARN_*` likewise
  // outranks a Yarn fixture's `.yarnrc.yml`.
  const scrubbedEnv = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) =>
        !key.startsWith('npm_config_') &&
        !key.toUpperCase().startsWith('YARN_'),
    ),
  );

  const child = spawn(process.execPath, [CLI_ENTRY, ...args], {
    cwd,
    env: {
      ...scrubbedEnv,
      // Deterministic output: no ANSI codes, no interactive assumptions.
      FORCE_COLOR: '0',
      NO_COLOR: '1',
      CI: '1',
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: ownProcessGroup,
  });

  let hasExited = false;
  const exited = new Promise<number>((resolve) => {
    child.on('exit', (code) => {
      hasExited = true;
      resolve(code ?? 1);
    });
  });

  const result = new Promise<CliResult>((resolve, reject) => {
    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));

    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });

    child.on('close', (code) => {
      clearTimeout(timer);

      if (timedOut) {
        reject(
          new Error(
            `versionflow ${args.join(' ')} timed out after ${String(timeoutMs)}ms\n` +
              `stdout:\n${stdout}\nstderr:\n${stderr}`,
          ),
        );
        return;
      }

      resolve({ exitCode: code ?? 1, stdout, stderr });
    });
  });

  const pid = child.pid;
  if (pid === undefined) {
    // `spawn` failed; `result` rejects through the 'error' event.
    return {
      pid: -1,
      signal: () => undefined,
      signalGroup: () => undefined,
      exited,
      result,
    };
  }

  return {
    pid,
    signal: (signal) => {
      // Once it has exited, its pid may already belong to another process.
      if (hasExited) return;
      try {
        process.kill(pid, signal);
      } catch (error) {
        // It exited before its 'exit' event was handled.
        if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error;
      }
    },
    signalGroup: (signal) => {
      if (!ownProcessGroup) {
        throw new Error('signalGroup needs a CLI started with ownProcessGroup');
      }
      process.kill(-pid, signal);
    },
    exited,
    result,
  };
}

/**
 * Spawn the built CLI against a fixture directory and wait for it to exit.
 * Never throws on a non-zero exit — the exit code is part of what tests assert
 * on.
 */
export function runCli(
  args: string[],
  options: RunCliOptions,
): Promise<CliResult> {
  return startCli(args, options).result;
}
