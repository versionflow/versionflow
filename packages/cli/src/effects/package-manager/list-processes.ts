import { execFile } from 'node:child_process';

export type ProcessListing = Map<number, { ppid: number; zombie: boolean }>;

/**
 * Every process on the machine, with its parent and whether it is a zombie
 * (exited, waiting to be reaped), from one `ps -A` listing. POSIX only.
 * Resolves `undefined` when `ps` cannot be run or its output not read; never
 * rejects.
 */
export function listProcesses(): Promise<ProcessListing | undefined> {
  return new Promise((resolve) => {
    execFile('ps', ['-A', '-o', 'pid=,ppid=,stat='], (error, stdout) => {
      if (error !== null) {
        resolve(undefined);
        return;
      }

      const listing: ProcessListing = new Map();
      for (const line of stdout.split('\n')) {
        const [pid, ppid, stat] = line.trim().split(/\s+/);
        if (pid === undefined || ppid === undefined || stat === undefined) {
          continue;
        }
        listing.set(Number(pid), {
          ppid: Number(ppid),
          zombie: stat.startsWith('Z'),
        });
      }
      resolve(listing.size > 0 ? listing : undefined);
    });
  });
}
