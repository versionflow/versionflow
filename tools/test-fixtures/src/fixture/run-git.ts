import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/**
 * Run git in a fixture with a pinned identity and neutralized host config, so
 * fixtures neither depend on nor write to the host's global git config, and
 * fixture creation can't hang or fail because of it (signed-commit
 * requirements, global hooks, commit templates, etc.).
 */
export async function runGit(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync(
    'git',
    [
      '-c',
      'user.email=e2e@versionflow.test',
      '-c',
      'user.name=VersionFlow E2E',
      '-c',
      'commit.gpgsign=false',
      '-c',
      'tag.gpgsign=false',
      '-c',
      'core.hooksPath=/dev/null',
      '-c',
      'commit.template=',
      '-c',
      'init.templateDir=',
      ...args,
    ],
    { cwd },
  );

  return stdout.trim();
}
