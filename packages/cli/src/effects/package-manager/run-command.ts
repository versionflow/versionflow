import { spawn } from 'node:child_process';
import { PROCESSES_STILL_RUNNING_ERROR_NAME } from '../../shared/constants/processes-still-running-error-name.js';
import { getProcessEnv } from '../process/index.js';
import { stopProcessTree } from './stop-process-tree.js';

type CommandResult = {
  stdout: string;
  stderr: string;
  /**
   * `null` when the child was ended by a signal, which leaves no exit code:
   * like any non-zero code, it is a failure.
   */
  exitCode: number | null;
  /** The signal that ended the child; absent when it exited on its own. */
  signal?: NodeJS.Signals;
};

/**
 * Spawn a subprocess and resolve with its captured output and exit code.
 * Never rejects on a non-zero exit code — only when the process cannot be
 * spawned at all. A child ended by a signal resolves with `exitCode: null`
 * and the signal's name, never with 0. When `inheritStdio` is true, output
 * streams to the parent's terminal and the returned `stdout`/`stderr` strings
 * are empty. `env` is layered over the inherited environment rather than
 * replacing it.
 *
 * With `abortSignal`, the command is stoppable: an abort stops the child and
 * every process below it (`stopProcessTree`: SIGTERM, then SIGKILL).
 * The promise still settles only once the child and every process seen below
 * it have exited, so an awaiting caller knows they are gone. If some could
 * not be stopped in time, it rejects with an error named
 * `PROCESSES_STILL_RUNNING_ERROR_NAME`. An abort before the call rejects
 * without spawning anything. Without an abort, no process listing is read.
 */
export function runCommand(
  command: string,
  args: string[],
  options: {
    cwd?: string;
    inheritStdio?: boolean;
    env?: Record<string, string>;
    abortSignal?: AbortSignal;
  } = {},
): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    const { abortSignal } = options;
    if (abortSignal?.aborted) {
      reject(new Error(`${command} was not started: the run was stopped.`));
      return;
    }

    const inherited = getProcessEnv();
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env ? { ...inherited, ...options.env } : inherited,
      stdio: options.inheritStdio ? 'inherit' : ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let childExited = false;
    let stopping: Promise<number[]> | undefined;

    child.on('exit', () => {
      childExited = true;
    });
    const stop = () => {
      const { pid } = child;
      if (pid === undefined) return;
      stopping = stopProcessTree({
        pid,
        hasExited: () => childExited,
        kill: (signal) => child.kill(signal),
      });
    };
    const settle = () => {
      abortSignal?.removeEventListener('abort', stop);
    };
    abortSignal?.addEventListener('abort', stop, { once: true });

    if (child.stdout) {
      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString();
      });
    }
    if (child.stderr) {
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString();
      });
    }

    child.on('error', (error) => {
      settle();
      reject(error);
    });

    child.on('close', (code, signal) => {
      settle();
      const result: CommandResult =
        signal === null
          ? { stdout, stderr, exitCode: code }
          : { stdout, stderr, exitCode: null, signal };
      if (stopping === undefined) {
        resolve(result);
        return;
      }

      void stopping.then((survivors) => {
        if (survivors.length === 0) {
          resolve(result);
          return;
        }
        const error = new Error(
          `${command} was stopped, but these processes it started are still running: ${survivors.join(', ')}.`,
        );
        error.name = PROCESSES_STILL_RUNNING_ERROR_NAME;
        reject(error);
      });
    });
  });
}
