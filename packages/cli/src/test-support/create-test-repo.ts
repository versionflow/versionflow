import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';

import { execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { onTestFinished } from 'vitest';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

type TestRepo = {
  dir: string;
  git(...args: string[]): Promise<string>;
  write(relativePath: string, contents: string): Promise<void>;
  commit(message: string): Promise<void>;
};

/**
 * A disposable git repository for one test, with host git config neutralized
 * so a developer's global hooks, signing requirements or commit template
 * cannot make these tests hang or fail.
 */
export async function createTestRepo(): Promise<TestRepo> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'vf-git-test-'));

  onTestFinished(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const git = async (...args: string[]): Promise<string> => {
    const { stdout } = await execFileAsync(
      'git',
      [
        '-c',
        'user.email=test@versionflow.test',
        '-c',
        'user.name=VersionFlow Test',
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
      { cwd: dir },
    );

    return stdout.trim();
  };

  await git('init', '-q', '-b', 'main');

  const write = async (relativePath: string, contents: string) => {
    const absolutePath = path.join(dir, relativePath);
    await mkdir(path.dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, contents, 'utf-8');
  };

  return {
    dir,
    git,
    write,
    async commit(message: string) {
      await git('add', '-A');
      await git('commit', '-q', '--no-verify', '-m', message);
    },
  };
}
