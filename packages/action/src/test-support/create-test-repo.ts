import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';

import { execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { onTestFinished } from 'vitest';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

type TestRepo = {
  dir: string;
  remoteDir: string;
  git(...args: string[]): Promise<string>;
  write(path: string, contents: string): Promise<void>;
  commit(message: string): Promise<string>;
};

/**
 * A disposable repository on `main` with a bare `origin`, for one test. Host
 * hooks, signing, commit template and identity do not apply to the commands run
 * through `git`; hooks and signing are also off in the repository's own config.
 */
export async function createTestRepo(): Promise<TestRepo> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'vf-action-git-test-'));
  const dir = path.join(root, 'work');
  const remoteDir = path.join(root, 'origin.git');

  onTestFinished(async () => {
    await rm(root, { recursive: true, force: true });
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

  const write = async (relativePath: string, contents: string) => {
    const absolutePath = path.join(dir, relativePath);
    await mkdir(path.dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, contents, 'utf-8');
  };

  await mkdir(dir);
  await git('init', '-q', '--bare', '-b', 'main', remoteDir);
  await git('init', '-q', '-b', 'main');
  await git('config', 'commit.gpgsign', 'false');
  await git('config', 'tag.gpgsign', 'false');
  await git('config', 'core.hooksPath', '/dev/null');
  await git('remote', 'add', 'origin', remoteDir);

  return {
    dir,
    remoteDir,
    git,
    write,
    async commit(message: string) {
      await git('add', '-A');
      await git('commit', '-q', '--no-verify', '--allow-empty', '-m', message);
      return git('rev-parse', 'HEAD');
    },
  };
}
