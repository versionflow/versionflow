import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

export type ProcessEntry = { ppid: number; zombie: boolean };

const execFileAsync = promisify(execFile);

/** Every process on the machine by pid, from one `ps` listing. */
export async function listProcesses(): Promise<Map<number, ProcessEntry>> {
  const { stdout } = await execFileAsync('ps', [
    '-A',
    '-o',
    'pid=,ppid=,stat=',
  ]);
  const processes = new Map<number, ProcessEntry>();
  for (const line of stdout.trim().split('\n')) {
    const [pid, ppid, stat] = line.trim().split(/\s+/);
    if (pid === undefined || ppid === undefined || stat === undefined) continue;
    processes.set(Number(pid), {
      ppid: Number(ppid),
      zombie: stat.startsWith('Z'),
    });
  }
  return processes;
}
