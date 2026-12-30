import {
  chmod,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { createTestRepo } from '../../../test-support/create-test-repo.js';
import { createGitClient } from '../create-git-client.js';

const SERVER_URL = 'https://github.com';
// base64 of "x-access-token:SECRET-TOKEN"
const BASIC = 'eC1hY2Nlc3MtdG9rZW46U0VDUkVULVRPS0VO';

describe('createGitClient', () => {
  it('resolves a ref to a commit, or undefined', async () => {
    const repo = await createTestRepo();
    const sha = await repo.commit('base');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    expect(await client.resolveCommit('main')).toBe(sha);
    expect(await client.resolveCommit('nope')).toBeUndefined();
  });

  it('fetches a branch of origin, or returns undefined without one', async () => {
    const repo = await createTestRepo();
    const sha = await repo.commit('base');
    await repo.git('push', '-q', 'origin', 'HEAD:refs/heads/r');
    await repo.git('update-ref', '-d', 'refs/remotes/origin/r');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    expect(await client.fetchBranch('r')).toBe(sha);
    expect(await repo.git('rev-parse', 'origin/r')).toBe(sha);
    expect(await client.fetchBranch('missing')).toBeUndefined();
  });

  it('fetches a commit the repository does not have', async () => {
    const repo = await createTestRepo();
    await repo.commit('base');
    await repo.git('push', '-q', 'origin', 'main');
    await repo.git('clone', '-q', repo.remoteDir, '../other');
    await repo.git('-C', '../other', 'commit', '--allow-empty', '-qm', 'more');
    await repo.git('-C', '../other', 'push', '-q', 'origin', 'main');
    const sha = await repo.git('-C', '../other', 'rev-parse', 'HEAD');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    expect(await client.fetchCommit(sha)).toBe(true);
    expect(await repo.git('cat-file', '-t', sha)).toBe('commit');
    expect(await client.fetchCommit('0'.repeat(40))).toBe(false);
  });

  it('does not count a commit behind a second parent as first-parent history', async () => {
    const repo = await createTestRepo();
    const base = await repo.commit('base');
    await repo.git('switch', '-q', '-c', 'side');
    const side = await repo.commit('side');
    await repo.git('switch', '-q', 'main');
    await repo.git('merge', '-q', '--no-ff', '-m', 'merge', 'side');
    const tip = await repo.git('rev-parse', 'HEAD');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    expect(await client.isOnFirstParentHistory(base, tip)).toBe(true);
    expect(await client.isOnFirstParentHistory(side, tip)).toBe(false);
  });

  it('reads the parents, message and tree of a commit', async () => {
    const repo = await createTestRepo();
    const base = await repo.commit('base');
    const sha = await repo.commit('Release main\n\nCut: abc');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    expect(await client.getParents(sha)).toEqual([base]);
    expect(await client.getParents(base)).toEqual([]);
    expect(await client.getMessage(sha)).toBe('Release main\n\nCut: abc');
    expect(await client.getTree(sha)).toBe(
      '4b825dc642cb6eb9a060e54bf8d69288fbee4904',
    );
  });

  it('reads a file of a commit, or undefined for a missing path', async () => {
    const repo = await createTestRepo();
    await repo.write('dir/a.txt', 'one\n');
    const sha = await repo.commit('base');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    expect(await client.readFile(sha, 'dir/a.txt')).toBe('one\n');
    expect(await client.readFile(sha, 'dir/b.txt')).toBeUndefined();
    expect(await client.readFile(sha, 'dir')).toBeUndefined();
  });

  it('lists the files below a directory of a commit', async () => {
    const repo = await createTestRepo();
    await repo.write('dir/a.txt', '1');
    await repo.write('dir/sub/é.md', '2');
    await repo.write('other.txt', '3');
    const sha = await repo.commit('base');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    expect(await client.listFiles(sha, 'dir')).toEqual([
      'dir/a.txt',
      'dir/sub/é.md',
    ]);
    expect(await client.listFiles(sha, 'missing')).toEqual([]);
  });

  it('lists what changed between two commits, a rename as two changes', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', 'same content');
    const from = await repo.commit('base');
    await repo.git('mv', 'a.txt', 'b.txt');
    const to = await repo.commit('rename');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    expect(await client.listChangedFiles(from, to)).toEqual([
      { path: 'a.txt', status: 'deleted' },
      { path: 'b.txt', status: 'added' },
    ]);
  });

  it('lists first-parent commits oldest first with their added files', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', '1');
    const from = await repo.commit('base');
    await repo.git('switch', '-q', '-c', 'side');
    await repo.write('side.md', 's');
    await repo.commit('side');
    await repo.git('switch', '-q', 'main');
    await repo.git('merge', '-q', '--no-ff', '-m', 'merge side', 'side');
    const merge = await repo.git('rev-parse', 'HEAD');
    await repo.write('a.txt', '2');
    const edit = await repo.commit('edit a');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    expect(await client.listFirstParentCommits(from, edit)).toEqual([
      { sha: merge, subject: 'merge side', addedFiles: ['side.md'] },
      { sha: edit, subject: 'edit a', addedFiles: [] },
    ]);
  });

  it('lists a commit without changes and one that adds several files', async () => {
    const repo = await createTestRepo();
    const from = await repo.commit('base');
    const empty = await repo.commit('nothing');
    await repo.write('b.txt', 'b');
    await repo.write('.versionflow/changesets/c.md', 'c');
    const added = await repo.commit('add two');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    expect(await client.listFirstParentCommits(from, added)).toEqual([
      { sha: empty, subject: 'nothing', addedFiles: [] },
      {
        sha: added,
        subject: 'add two',
        addedFiles: ['.versionflow/changesets/c.md', 'b.txt'],
      },
    ]);
  });

  it('counts the first-parent commits of a range', async () => {
    const repo = await createTestRepo();
    const from = await repo.commit('base');
    await repo.git('switch', '-q', '-c', 'side');
    await repo.commit('side one');
    await repo.commit('side two');
    await repo.git('switch', '-q', 'main');
    await repo.git('merge', '-q', '--no-ff', '-m', 'merge side', 'side');
    const tip = await repo.commit('after');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    expect(await client.countFirstParentCommits(from, tip)).toBe(2);
    expect(await client.countFirstParentCommits(tip, tip)).toBe(0);
  });

  it('switches to a local branch at HEAD, moving an existing one', async () => {
    const repo = await createTestRepo();
    await repo.commit('base');
    await repo.git('branch', 'r');
    const head = await repo.commit('next');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    await client.switchToLocalBranch('r');

    expect(await repo.git('symbolic-ref', '--short', 'HEAD')).toBe('r');
    expect(await repo.git('rev-parse', 'HEAD')).toBe(head);
  });

  it('commits only the named paths', async () => {
    const repo = await createTestRepo();
    await repo.write('a.txt', '1');
    await repo.write('gone.md', 'x');
    await repo.commit('base');
    await repo.write('a.txt', '2');
    await repo.write('stray.log', 'noise');
    await repo.write('staged.log', 'noise');
    await repo.git('add', 'staged.log');
    await repo.git('rm', '-q', '--cached', 'gone.md');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    const sha = await client.commitFiles({
      paths: ['a.txt'],
      removedPaths: ['gone.md'],
      message: 'Release main',
    });

    expect(await repo.git('rev-parse', 'HEAD')).toBe(sha);
    expect(await client.listChangedFiles(`${sha}~1`, sha)).toEqual([
      { path: 'a.txt', status: 'modified' },
      { path: 'gone.md', status: 'deleted' },
    ]);
  });

  it('commits as the configured user', async () => {
    const repo = await createTestRepo();
    await repo.commit('base');
    await repo.git('config', 'user.name', 'Ada');
    await repo.git('config', 'user.email', 'ada@versionflow.test');
    await repo.write('a.txt', '1');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    await client.commitFiles({
      paths: ['a.txt'],
      removedPaths: [],
      message: 'm',
    });

    expect(await repo.git('log', '-1', '--format=%an <%ae>|%cn <%ce>')).toBe(
      'Ada <ada@versionflow.test>|Ada <ada@versionflow.test>',
    );
  });

  it('commits as github-actions[bot] unless both name and email are set', async () => {
    const repo = await createTestRepo();
    await repo.commit('base');
    await repo.git('config', 'user.name', 'Ada');
    await repo.write('a.txt', '1');
    vi.stubEnv('HOME', repo.remoteDir);
    vi.stubEnv('XDG_CONFIG_HOME', repo.remoteDir);
    onTestFinished(() => {
      vi.unstubAllEnvs();
    });
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    await client.commitFiles({
      paths: ['a.txt'],
      removedPaths: [],
      message: 'm',
    });

    expect(await repo.git('log', '-1', '--format=%an <%ae>|%cn <%ce>')).toBe(
      'github-actions[bot] <41898282+github-actions[bot]@users.noreply.github.com>|github-actions[bot] <41898282+github-actions[bot]@users.noreply.github.com>',
    );
  });

  it('runs no hook when it switches branches and commits', async () => {
    const repo = await createTestRepo();
    await repo.commit('base');
    for (const hook of [
      'post-checkout',
      'pre-commit',
      'prepare-commit-msg',
      'commit-msg',
      'post-commit',
    ]) {
      await repo.write(
        `../hooks/${hook}`,
        `#!/bin/sh\ntouch "${repo.dir}/../${hook}.ran"\necho changed > "$1"\n`,
      );
      await chmod(`${repo.dir}/../hooks/${hook}`, 0o755);
    }
    await repo.git('config', 'core.hooksPath', `${repo.dir}/../hooks`);
    await repo.write('a.txt', '1');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    await client.switchToLocalBranch('r');
    await client.commitFiles({
      paths: ['a.txt'],
      removedPaths: [],
      message: 'Release main',
    });

    expect(await readdir(`${repo.dir}/..`)).toEqual(
      expect.not.arrayContaining([expect.stringMatching(/\.ran$/)]),
    );
    expect(await repo.git('log', '-1', '--format=%B')).toBe('Release main');
  });

  it('keeps INPUT_TOKEN out of the environment of git', async () => {
    const repo = await createTestRepo();
    await repo.commit('base');
    await repo.git('push', '-q', 'origin', 'HEAD:refs/heads/r');
    await repo.write(
      '../upload-pack',
      `#!/bin/sh\nenv >> "${repo.dir}/../environment"\nexec git-upload-pack "$@"\n`,
    );
    await chmod(`${repo.dir}/../upload-pack`, 0o755);
    await repo.git(
      'config',
      'remote.origin.uploadpack',
      `${repo.dir}/../upload-pack`,
    );
    vi.stubEnv('INPUT_TOKEN', 'SECRET-TOKEN');
    vi.stubEnv('VERSIONFLOW_TEST_MARKER', 'present');
    onTestFinished(() => {
      vi.unstubAllEnvs();
    });

    for (const token of [undefined, 'SECRET-TOKEN']) {
      await createGitClient({
        cwd: repo.dir,
        token,
        serverUrl: SERVER_URL,
      }).fetchBranch('r');
    }

    const environment = await readFile(`${repo.dir}/../environment`, 'utf-8');
    expect(environment.match(/VERSIONFLOW_TEST_MARKER=present/g)).toHaveLength(
      4,
    );
    expect(environment).not.toContain('INPUT_TOKEN');
  });

  it('creates a branch only when it does not exist', async () => {
    const repo = await createTestRepo();
    const first = await repo.commit('base');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    expect(
      await client.pushBranch({ branch: 'r', expectedRemoteSha: undefined }),
    ).toEqual({ ok: true });
    await repo.commit('next');
    expect(
      await client.pushBranch({ branch: 'r', expectedRemoteSha: undefined }),
    ).toEqual({
      ok: false,
      reason: 'The remote branch "r" is not at the commit this run read.',
    });
    expect(await repo.git('ls-remote', 'origin', 'refs/heads/r')).toContain(
      first,
    );
  });

  it('overwrites a remote branch that is at the expected commit', async () => {
    const repo = await createTestRepo();
    const first = await repo.commit('base');
    await repo.git('push', '-q', 'origin', 'HEAD:refs/heads/r');
    await repo.git('commit', '-q', '--amend', '--allow-empty', '-m', 'redone');
    const redone = await repo.git('rev-parse', 'HEAD');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    expect(
      await client.pushBranch({ branch: 'r', expectedRemoteSha: first }),
    ).toEqual({ ok: true });
    expect(await repo.git('ls-remote', 'origin', 'refs/heads/r')).toContain(
      redone,
    );
  });

  it('refuses to push when the remote branch moved', async () => {
    const repo = await createTestRepo();
    const firstSha = await repo.commit('base');
    await repo.git('push', '-q', 'origin', 'HEAD:refs/heads/r');
    await repo.git('clone', '-q', '-b', 'r', repo.remoteDir, '../other');
    await repo.git('-C', '../other', 'commit', '--allow-empty', '-qm', 'moved');
    await repo.git('-C', '../other', 'push', '-q', 'origin', 'r');
    const movedSha = await repo.git('-C', '../other', 'rev-parse', 'HEAD');
    await repo.commit('mine');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    expect(
      await client.pushBranch({ branch: 'r', expectedRemoteSha: firstSha }),
    ).toEqual({
      ok: false,
      reason: 'The remote branch "r" is not at the commit this run read.',
    });
    expect(await repo.git('ls-remote', 'origin', 'refs/heads/r')).toContain(
      movedSha,
    );
  });

  it('deletes a remote branch', async () => {
    const repo = await createTestRepo();
    await repo.commit('base');
    await repo.git('push', '-q', 'origin', 'HEAD:refs/heads/r');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    await client.deleteRemoteBranch('r');

    expect(await repo.git('ls-remote', 'origin', 'refs/heads/r')).toBe('');
  });

  it('pushes new tags and leaves a conflicting tag alone', async () => {
    const repo = await createTestRepo();
    const first = await repo.commit('base');
    await repo.git('tag', 'pkg@1.0.0');
    await repo.git('push', '-q', 'origin', 'refs/tags/pkg@1.0.0');
    await repo.git('tag', '-d', 'pkg@1.0.0');
    await repo.commit('next');
    await repo.git('tag', 'pkg@1.0.0');
    await repo.git('tag', 'pkg@1.1.0');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    expect(await client.pushTags(['pkg@1.0.0', 'pkg@1.1.0'])).toEqual({
      pushed: ['pkg@1.1.0'],
      failed: [
        {
          name: 'pkg@1.0.0',
          error: 'The tag already exists on the remote at another commit.',
        },
      ],
    });
    expect(
      await repo.git('ls-remote', 'origin', 'refs/tags/pkg@1.0.0'),
    ).toContain(first);
  });

  it('reports a tag already on the remote at the same commit as pushed', async () => {
    const repo = await createTestRepo();
    await repo.commit('base');
    await repo.git('tag', 'light');
    await repo.git('tag', '-a', '-m', 'remote', 'annotated');
    await repo.git('push', '-q', 'origin', 'light', 'annotated');
    await repo.git('tag', '-f', 'annotated', 'HEAD');
    const client = createGitClient({
      cwd: repo.dir,
      token: undefined,
      serverUrl: SERVER_URL,
    });

    expect(await client.pushTags(['light', 'annotated'])).toEqual({
      pushed: ['light', 'annotated'],
      failed: [],
    });
  });

  it('sends the token as the only authorization header and keeps it out of config and errors', async () => {
    const repo = await createTestRepo();
    await repo.commit('base');
    await repo.git('tag', 'v1');
    const received: string[] = [];
    const server = createServer((request, response) => {
      received.push(
        ...request.rawHeaders.filter((value) => value.startsWith('basic ')),
      );
      response.writeHead(403).end();
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    onTestFinished(() => {
      server.close();
    });
    const url = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
    await repo.git('remote', 'set-url', 'origin', `${url}/repo.git`);
    await repo.git(
      'config',
      `http.${url}/.extraheader`,
      'AUTHORIZATION: basic persisted',
    );
    const config = await repo.git('config', '--local', '--list');
    const client = createGitClient({
      cwd: repo.dir,
      token: 'SECRET-TOKEN',
      serverUrl: url,
    });

    const errors = await Promise.all(
      [client.fetchBranch('r'), client.deleteRemoteBranch('r')].map((call) =>
        call.then(() => 'resolved', String),
      ),
    );
    const push = await client.pushBranch({
      branch: 'r',
      expectedRemoteSha: undefined,
    });
    const tags = await client.pushTags(['v1']);
    const fetched = await client.fetchCommit('0'.repeat(40));

    const output = JSON.stringify([errors, push, tags]);
    expect(errors).toEqual([
      expect.stringContaining('403'),
      expect.stringContaining('403'),
    ]);
    expect(push).toEqual({ ok: false, reason: expect.any(String) as string });
    expect(tags.pushed).toEqual([]);
    expect(fetched).toBe(false);
    expect(output).not.toContain('SECRET-TOKEN');
    expect(output).not.toContain(BASIC);
    expect(new Set(received)).toEqual(new Set([`basic ${BASIC}`]));
    expect(await repo.git('config', '--local', '--list')).toBe(config);
  });

  describe('output repository operations', () => {
    it('starts a repository from a remote that has no commit, commits the work tree and tags it', async () => {
      const repo = await createTestRepo();
      const dir = await mkdtemp(path.join(path.dirname(repo.dir), 'out-'));
      const client = createGitClient({
        cwd: dir,
        token: undefined,
        serverUrl: SERVER_URL,
      });

      await client.init(repo.remoteDir);
      await writeFile(path.join(dir, 'a.txt'), 'a');
      await mkdir(path.join(dir, 'dir'));
      await writeFile(path.join(dir, 'dir', 'b.txt'), 'b');

      expect(await client.listRemoteTags()).toEqual([]);
      const first = await client.commitWorkTree({
        message: 'v1.0.0\n',
        parent: undefined,
      });
      expect(
        await client.pushBranch({
          branch: 'main',
          expectedRemoteSha: undefined,
        }),
      ).toEqual({ ok: true });
      await client.setRemoteTag({
        name: 'v1.0.0',
        commit: first,
        force: false,
      });

      expect(await client.listRemoteTags()).toEqual([
        { name: 'v1.0.0', sha: first },
      ]);
      expect(
        await repo.git(
          '-C',
          repo.remoteDir,
          'ls-tree',
          '-r',
          '--name-only',
          'main',
        ),
      ).toBe('a.txt\ndir/b.txt');
      expect(
        await repo.git('-C', repo.remoteDir, 'rev-list', '--count', 'main'),
      ).toBe('1');
    });

    it('initialises an existing empty directory on an unborn main', async () => {
      const repo = await createTestRepo();
      const dir = await mkdtemp(path.join(path.dirname(repo.dir), 'out-'));
      const client = createGitClient({
        cwd: dir,
        token: undefined,
        serverUrl: SERVER_URL,
      });

      await client.init(repo.remoteDir);

      expect(await repo.git('-C', dir, 'symbolic-ref', 'HEAD')).toBe(
        'refs/heads/main',
      );
      expect(await repo.git('-C', dir, 'remote', 'get-url', 'origin')).toBe(
        repo.remoteDir,
      );
    });

    it('commits only what the work tree holds, on top of the given parent', async () => {
      const repo = await createTestRepo();
      await repo.write('a.txt', 'a');
      const parent = await repo.commit('first');
      await repo.git('push', '-q', 'origin', 'main');
      const dir = await mkdtemp(path.join(path.dirname(repo.dir), 'out-'));
      const client = createGitClient({
        cwd: dir,
        token: undefined,
        serverUrl: SERVER_URL,
      });
      await client.init(repo.remoteDir);
      expect(await client.fetchBranch('main')).toBe(parent);
      await writeFile(path.join(dir, 'c.txt'), 'c');

      const sha = await client.commitWorkTree({ message: 'next', parent });

      expect(await repo.git('-C', dir, 'rev-parse', `${sha}^`)).toBe(parent);
      expect(await repo.git('-C', dir, 'rev-parse', 'HEAD')).toBe(sha);
      expect(
        await repo.git('-C', dir, 'ls-tree', '-r', '--name-only', sha),
      ).toBe('c.txt');
    });

    it('commits a tree equal to its parent', async () => {
      const repo = await createTestRepo();
      const dir = await mkdtemp(path.join(path.dirname(repo.dir), 'out-'));
      const client = createGitClient({
        cwd: dir,
        token: undefined,
        serverUrl: SERVER_URL,
      });
      await client.init(repo.remoteDir);
      await writeFile(path.join(dir, 'a.txt'), 'a');
      const parent = await client.commitWorkTree({
        message: 'one',
        parent: undefined,
      });

      const sha = await client.commitWorkTree({ message: 'two', parent });

      expect(sha).not.toBe(parent);
      expect(await repo.git('-C', dir, 'rev-parse', `${sha}^{tree}`)).toBe(
        await repo.git('-C', dir, 'rev-parse', `${parent}^{tree}`),
      );
    });

    it('commits files that an ignore rule would skip', async () => {
      const repo = await createTestRepo();
      const dir = await mkdtemp(path.join(path.dirname(repo.dir), 'out-'));
      const client = createGitClient({
        cwd: dir,
        token: undefined,
        serverUrl: SERVER_URL,
      });
      await client.init(repo.remoteDir);
      await writeFile(path.join(dir, '.git', 'info', 'exclude'), 'dist/\n');
      await mkdir(path.join(dir, 'dist'));
      await writeFile(path.join(dir, 'dist', 'index.js'), 'x');

      const sha = await client.commitWorkTree({
        message: 'v1',
        parent: undefined,
      });

      expect(
        await repo.git('-C', dir, 'ls-tree', '-r', '--name-only', sha),
      ).toBe('dist/index.js');
    });

    it('leaves a tag that exists at another commit alone unless forced', async () => {
      const repo = await createTestRepo();
      const first = await repo.commit('first');
      const second = await repo.commit('second');
      await repo.git('push', '-q', 'origin', 'main');
      const client = createGitClient({
        cwd: repo.dir,
        token: undefined,
        serverUrl: SERVER_URL,
      });
      const remoteTag = (name: string) =>
        repo.git('-C', repo.remoteDir, 'rev-parse', `refs/tags/${name}`);

      await client.setRemoteTag({
        name: 'v1.0.0',
        commit: first,
        force: false,
      });
      await expect(
        client.setRemoteTag({ name: 'v1.0.0', commit: second, force: false }),
      ).rejects.toThrow();
      expect(await remoteTag('v1.0.0')).toBe(first);
      await client.setRemoteTag({
        name: 'v1.0.0',
        commit: first,
        force: false,
      });
      await client.setRemoteTag({ name: 'v1', commit: first, force: false });
      await client.setRemoteTag({ name: 'v1', commit: second, force: true });
      expect(await remoteTag('v1')).toBe(second);
    });

    it('gives the commit of an annotated tag, each tag once', async () => {
      const repo = await createTestRepo();
      const commit = await repo.commit('first');
      await repo.git('push', '-q', 'origin', 'main');
      await repo.git('tag', '-a', 'v1.0.0', '-m', 'annotated');
      await repo.git('tag', 'v2.0.0');
      await repo.git('push', '-q', 'origin', 'v1.0.0', 'v2.0.0');
      const client = createGitClient({
        cwd: repo.dir,
        token: undefined,
        serverUrl: SERVER_URL,
      });

      expect(await client.listRemoteTags()).toEqual([
        { name: 'v1.0.0', sha: commit },
        { name: 'v2.0.0', sha: commit },
      ]);
    });
  });
});
