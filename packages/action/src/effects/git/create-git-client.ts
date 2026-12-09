import { simpleGit } from 'simple-git';
import { readEnvironment } from '../process/index.js';
import type { GitClient } from '../../shared/types/git-client.js';

const BOT_NAME = 'github-actions[bot]';
const BOT_EMAIL = '41898282+github-actions[bot]@users.noreply.github.com';
/** Variables simple-git refuses in an environment that is passed to it. */
const GUARDED_VARIABLE = /^(git_.*|editor|visual|pager|prefix|ssh_askpass)$/i;
const HEADER_VARIABLE = 'VERSIONFLOW_GIT_HEADER';
const EMPTY_VARIABLE = 'VERSIONFLOW_GIT_NO_HEADER';
const CHANGE_STATUSES = {
  A: 'added',
  D: 'deleted',
} as const;

/**
 * A git client for the repository at `cwd`. With a `token`, the commands that
 * talk to `origin` authenticate to `serverUrl` with it; the token is not put in
 * arguments, URLs or git config files, and is removed from error messages.
 */
export function createGitClient(input: {
  cwd: string;
  token: string | undefined;
  serverUrl: string;
}): GitClient {
  const { cwd, token } = input;
  const credential =
    token === undefined
      ? undefined
      : Buffer.from(`x-access-token:${token}`).toString('base64');

  // One simple-git instance per call: an instance queues its tasks.
  const run = (args: string[]) => simpleGit({ baseDir: cwd }).raw(args);

  const runRemote = async (args: string[]): Promise<string> => {
    if (token === undefined || credential === undefined) return run(args);

    const key = `http.${input.serverUrl.replace(/\/+$/, '')}/.extraheader`;
    const environment = Object.fromEntries(
      Object.entries(readEnvironment()).filter(
        ([name]) => !GUARDED_VARIABLE.test(name),
      ),
    );

    try {
      return await simpleGit({ baseDir: cwd })
        .env({
          ...environment,
          [EMPTY_VARIABLE]: '',
          [HEADER_VARIABLE]: `AUTHORIZATION: basic ${credential}`,
        })
        .raw([
          // The empty value drops headers set in config files for this URL.
          `--config-env=${key}=${EMPTY_VARIABLE}`,
          `--config-env=${key}=${HEADER_VARIABLE}`,
          ...args,
        ]);
    } catch (error) {
      if (error instanceof Error) {
        for (const field of ['message', 'stack'] as const) {
          error[field] = (error[field] ?? '')
            .replaceAll(token, '***')
            .replaceAll(credential, '***');
        }
      }
      throw error;
    }
  };

  const resolveCommit = async (ref: string) => {
    const output = await run([
      'rev-parse',
      '--verify',
      '--quiet',
      '--end-of-options',
      `${ref}^{commit}`,
    ]);
    return output.trim() || undefined;
  };

  /** The commit `ref` of `origin` points at, through an annotated tag too. */
  const readRemoteRef = async (ref: string) => {
    const output = await runRemote(['ls-remote', 'origin', ref, `${ref}^{}`]);
    const shas = new Map(
      toLines(output).map((line) => {
        const [sha = '', name = ''] = line.split('\t');
        return [name, sha];
      }),
    );
    return shas.get(`${ref}^{}`) ?? shas.get(ref);
  };

  const readConfig = async (key: string) =>
    (await run(['config', '--get', key])).trim();

  const pushTag = async (name: string): Promise<string | undefined> => {
    const ref = `refs/tags/${name}`;
    try {
      await runRemote([
        'push',
        '--porcelain',
        '--no-verify',
        'origin',
        `${ref}:${ref}`,
      ]);
      return undefined;
    } catch (error) {
      const remote = await readRemoteRef(ref).catch(() => undefined);
      if (remote === undefined) return toMessage(error);
      return remote === (await resolveCommit(ref))
        ? undefined
        : 'The tag already exists on the remote at another commit.';
    }
  };

  return {
    resolveCommit,
    async fetchBranch(branch) {
      const ref = `refs/heads/${branch}`;
      if ((await readRemoteRef(ref)) === undefined) return undefined;
      const tracking = `refs/remotes/origin/${branch}`;
      await runRemote(['fetch', '--no-tags', 'origin', `+${ref}:${tracking}`]);
      return resolveCommit(tracking);
    },
    async fetchCommit(sha) {
      if ((await resolveCommit(sha)) !== undefined) return true;
      try {
        await runRemote(['fetch', '--no-tags', 'origin', sha]);
      } catch {
        return false;
      }
      return (await resolveCommit(sha)) !== undefined;
    },
    async isOnFirstParentHistory(commit, tip) {
      const history = await run(['rev-list', '--first-parent', tip]);
      const sha = await resolveCommit(commit);
      return sha !== undefined && toLines(history).includes(sha);
    },
    async getParents(commit) {
      const output = await run(['rev-list', '--parents', '-n', '1', commit]);
      return output.trim().split(' ').slice(1);
    },
    async getMessage(commit) {
      return (await run(['log', '-1', '--format=%B', commit])).trimEnd();
    },
    async getTree(commit) {
      return (await run(['rev-parse', '--verify', `${commit}^{tree}`])).trim();
    },
    async readFile(commit, path) {
      const entry = await run([
        '--literal-pathspecs',
        'ls-tree',
        commit,
        '--',
        path,
      ]);
      return entry.split(' ')[1] === 'blob'
        ? run(['cat-file', 'blob', `${commit}:${path}`])
        : undefined;
    },
    async listFiles(commit, directory) {
      const output = await run([
        '--literal-pathspecs',
        'ls-tree',
        '-r',
        '-z',
        '--name-only',
        commit,
        '--',
        `${directory}/`,
      ]);
      return toEntries(output);
    },
    async listChangedFiles(from, to) {
      const output = await run([
        'diff',
        '--name-status',
        '--no-renames',
        '-z',
        from,
        to,
      ]);
      const entries = toEntries(output);
      return entries.flatMap((status, index) => {
        const path = entries[index + 1];
        if (index % 2 !== 0 || path === undefined) return [];
        return [
          {
            path,
            status:
              status === 'A' || status === 'D'
                ? CHANGE_STATUSES[status]
                : ('modified' as const),
          },
        ];
      });
    },
    async listFirstParentCommits(from, to) {
      const output = await run([
        'rev-list',
        '--first-parent',
        '--reverse',
        `${from}..${to}`,
      ]);
      return Promise.all(
        toLines(output).map(async (sha) => ({
          sha,
          subject: (await run(['log', '-1', '--format=%s', sha])).trimEnd(),
          addedFiles: toEntries(
            await run([
              'log',
              // Not `-1`: with a filter it would go on to an older commit.
              '--no-walk',
              '--diff-merges=first-parent',
              '--no-renames',
              '--diff-filter=A',
              '--name-only',
              '--format=',
              '-z',
              sha,
            ]),
          ),
        })),
      );
    },
    async switchToLocalBranch(name) {
      await run(['switch', '--quiet', '-C', name]);
    },
    async commitFiles({ paths, removedPaths, message }) {
      // Empties the index of anything staged before this call.
      await run(['reset', '--quiet']);
      if (paths.length > 0) {
        await run(['--literal-pathspecs', 'add', '--force', '--', ...paths]);
      }
      if (removedPaths.length > 0) {
        await run([
          '--literal-pathspecs',
          'rm',
          '--cached',
          '--quiet',
          '--ignore-unmatch',
          '--',
          ...removedPaths,
        ]);
      }
      const configured =
        (await readConfig('user.name')) && (await readConfig('user.email'));
      const identity = configured
        ? []
        : ['-c', `user.name=${BOT_NAME}`, '-c', `user.email=${BOT_EMAIL}`];
      // A hook could add files to the commit.
      await run([
        ...identity,
        'commit',
        '--quiet',
        '--no-verify',
        '-m',
        message,
      ]);
      return (await run(['rev-parse', 'HEAD'])).trim();
    },
    async pushBranch({ branch, expectedRemoteSha }) {
      const ref = `refs/heads/${branch}`;
      try {
        await runRemote([
          'push',
          '--porcelain',
          '--no-verify',
          `--force-with-lease=${ref}:${expectedRemoteSha ?? ''}`,
          'origin',
          `HEAD:${ref}`,
        ]);
        return { ok: true };
      } catch (error) {
        const output = toMessage(error);
        return {
          ok: false,
          reason: output.includes('(stale info)')
            ? `The remote branch "${branch}" is not at the commit this run read.`
            : output,
        };
      }
    },
    async deleteRemoteBranch(branch) {
      await runRemote([
        'push',
        '--no-verify',
        'origin',
        '--delete',
        `refs/heads/${branch}`,
      ]);
    },
    async pushTags(names) {
      const pushed: string[] = [];
      const failed: { name: string; error: string }[] = [];
      for (const name of names) {
        const error = await pushTag(name);
        if (error === undefined) pushed.push(name);
        else failed.push({ name, error });
      }
      return { pushed, failed };
    },
  };
}

function toMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function toLines(output: string): string[] {
  return output.split('\n').filter(Boolean);
}

/** The entries of NUL-separated output. */
function toEntries(output: string): string[] {
  return output.split('\0').filter(Boolean);
}
