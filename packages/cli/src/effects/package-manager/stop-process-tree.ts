import { isWindowsPlatform, signalProcess } from '../process/index.js';
import { killProcessTreeOnWindows } from './kill-process-tree-on-windows.js';
import type { ProcessListing } from './list-processes.js';
import { listProcesses } from './list-processes.js';

/**
 * How long the processes being stopped get to exit after SIGTERM before they
 * are sent SIGKILL.
 */
const STOP_GRACE_PERIOD_MS = 5_000;

/**
 * How long to wait after SIGKILL before giving up on a process that is still
 * running.
 */
const KILL_WAIT_MS = 5_000;

const POLL_INTERVAL_MS = 50;

/** A child process of this one, which Node reaps and reports the exit of. */
type StoppedChild = {
  pid: number;
  hasExited: () => boolean;
  kill: (signal: NodeJS.Signals) => void;
};

/**
 * Stop `child` and every process below it, and resolve once they are all
 * gone: with `[]`, or with the pids still running when the wait ran out.
 * Never rejects.
 *
 * Before anything is signalled, the descendants are read from a `ps`
 * listing; the child and each of them get SIGTERM. Every
 * process seen below the child or below a tracked process is tracked, and
 * the listing is read again while waiting, so a process spawned after the
 * first look is signalled too, and one reparented when its parent died is
 * still waited for. A zombie counts as gone: it has exited and only awaits a
 * reaper that a container may not have.
 *
 * `STOP_GRACE_PERIOD_MS` after SIGTERM, everything still running gets
 * SIGKILL, and after `KILL_WAIT_MS` more the wait gives up and reports the
 * survivors. Without `ps` only the child itself can be seen and stopped.
 *
 * On Windows the tree is killed at once (see `killProcessTreeOnWindows`), and
 * only the direct child's exit is waited for.
 */
export async function stopProcessTree(child: StoppedChild): Promise<number[]> {
  const termDeadline = Date.now() + STOP_GRACE_PERIOD_MS;
  const killDeadline = termDeadline + KILL_WAIT_MS;

  if (isWindowsPlatform()) {
    await killProcessTreeOnWindows(child.pid);
    while (!child.hasExited() && Date.now() < killDeadline) {
      await sleep(POLL_INTERVAL_MS);
    }
    return child.hasExited() ? [] : [child.pid];
  }

  let listing: ProcessListing | undefined = await listProcesses();
  const tracked = new Set<number>();
  let stopSignal: NodeJS.Signals = 'SIGTERM';

  const isRunning = (pid: number): boolean => {
    const entry = listing?.get(pid);
    return entry !== undefined && !entry.zombie;
  };

  /** Track every running process below the child or a tracked process. */
  const trackNew = (): number[] => {
    if (listing === undefined) return [];
    const childrenOf = new Map<number, number[]>();
    for (const [pid, { ppid }] of listing) {
      childrenOf.set(ppid, [...(childrenOf.get(ppid) ?? []), pid]);
    }

    const found: number[] = [];
    const queue = [child.pid, ...[...tracked].filter(isRunning)];
    const seen = new Set(queue);
    for (let parent = queue.shift(); parent !== undefined; ) {
      for (const pid of childrenOf.get(parent) ?? []) {
        if (seen.has(pid)) continue;
        seen.add(pid);
        queue.push(pid);
        if (!tracked.has(pid) && isRunning(pid)) {
          tracked.add(pid);
          found.push(pid);
        }
      }
      parent = queue.shift();
    }
    return found;
  };

  const signalAll = (pids: number[], signal: NodeJS.Signals) => {
    for (const pid of pids) signalProcess(pid, signal);
  };

  const descendants = trackNew();
  child.kill(stopSignal);
  signalAll(descendants, stopSignal);

  for (;;) {
    const running = [...tracked].filter(isRunning);
    if (child.hasExited() && running.length === 0) return [];

    const now = Date.now();
    if (now >= killDeadline) {
      return child.hasExited() ? running : [child.pid, ...running];
    }
    if (stopSignal === 'SIGTERM' && now >= termDeadline) {
      stopSignal = 'SIGKILL';
      if (!child.hasExited()) child.kill(stopSignal);
      signalAll(running, stopSignal);
    }

    await sleep(POLL_INTERVAL_MS);
    // A failed listing keeps the last one: what was running is assumed to be.
    listing = (await listProcesses()) ?? listing;
    signalAll(trackNew(), stopSignal);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
