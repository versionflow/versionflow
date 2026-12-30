import { simpleGit } from 'simple-git';
import { readEnvironment } from '../process/index.js';
import type { GitClient } from '../../shared/types/git-client.js';

const BOT_NAME = 'github-actions[bot]';
const BOT_EMAIL = '41898282+github-actions[bot]@users.noreply.github.com';
/** Variables simple-git refuses in an environment that is passed to it. */
const GUARDED_VARIABLE = /^(git_.*|editor|visual|pager|prefix|ssh_askpass)$/i;
/** The variable that holds the token; no git process receives it. */
const HIDDEN_VARIABLE = 'INPUT_TOKEN';
/** A hooks directory that holds no hook, so that no git call runs one. */
const NO_HOOKS = 'core.hooksPath=/dev/null';
const HEADER_VARIABLE = 'VERSIONFLOW_GIT_HEADER';
const EMPTY_VARIABLE = 'VERSIONFLOW_GIT_NO_HEADER';
const CHANGE_STATUSES = {
  A: 'added',
  D: 'deleted',
} as const;

/**
 * A git client for the repository at `cwd`. With a `token`, the commands that
 * talk to `origin` authenticate to `serverUrl` with it; the token is not put in
 * arguments, URLs or git config files, and is removed from error messages. No
 * git call runs a hook, and none receives `INPUT_TOKEN` in its environment.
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

  const environment = () =>
    Object.fromEntries(
      Object.entries(readEnvironment()).filter(
        ([name]) => name !== HIDDEN_VARIABLE && !GUARDED_VARIABLE.test(name),
      ),
    );
  // One simple-git instance per call: an instance queues its tasks.
  const createGit = () =>
    simpleGit({
      baseDir: cwd,
      config: [NO_HOOKS],
      allowConfig: ['core.hooksPath'],
    });

  const run = (args: string[]) => createGit().env(environment()).raw(args);

  const runRemote = async (args: string[]): Promise<string> => {
    if (token === undefined || credential === undefined) return run(args);

    const key = `http.${input.serverUrl.replace(/\/+$/, '')}/.extraheader`;

    try {
      return await createGit()
        .env({
          ...environment(),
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

  const identityArguments = async () => {
    const configured =
      (await readConfig('user.name')) && (await readConfig('user.email'));
    return configured
      ? []
      : ['-c', `user.name=${BOT_NAME}`, '-c', `user.email=${BOT_EMAIL}`];
  };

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
    async countFirstParentCommits(from, to) {
      const output = await run([
        'rev-list',
        '--count',
        '--first-parent',
        `${from}..${to}`,
      ]);
      return Number(output.trim());
    },
    async listFirstParentCommits(from, to) {
      const output = await run([
        'log',
        '--first-parent',
        '--reverse',
        '--diff-merges=first-parent',
        '--no-renames',
        '--name-status',
        '-z',
        '--format=%H%x00%s',
        `${from}..${to}`,
      ]);
      return toCommits(output);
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
      await run([
        ...(await identityArguments()),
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
    async init(remoteUrl) {
      await run(['init', '--quiet', '--initial-branch=main']);
      await run(['remote', 'add', 'origin', remoteUrl]);
    },
    async listRemoteTags() {
      const output = await runRemote(['ls-remote', '--tags', 'origin']);
      const tags = new Map<string, string>();
      for (const line of toLines(output)) {
        const [sha = '', ref = ''] = line.split('\t');
        const peeled = ref.endsWith('^{}');
        const name = (peeled ? ref.slice(0, -3) : ref).replace(
          /^refs\/tags\//,
          '',
        );
        // The peeled line follows its tag object and gives the commit.
        if (peeled || !tags.has(name)) tags.set(name, sha);
      }
      return [...tags].map(([name, sha]) => ({ name, sha }));
    },
    async commitWorkTree({ message, parent }) {
      await run(['add', '-A', '--force']);
      const tree = (await run(['write-tree'])).trim();
      const commit = (
        await run([
          ...(await identityArguments()),
          'commit-tree',
          tree,
          ...(parent === undefined ? [] : ['-p', parent]),
          '-m',
          message,
        ])
      ).trim();
      await run(['update-ref', 'HEAD', commit]);
      return commit;
    },
    async setRemoteTag({ name, commit, force }) {
      await runRemote([
        'push',
        '--porcelain',
        '--no-verify',
        ...(force ? ['--force'] : []),
        'origin',
        `${commit}:refs/tags/${name}`,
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

/**
 * The commits of `git log -z --name-status --format=%H%x00%s`: per commit its
 * sha, its subject and, after a newline, pairs of status and path. A status is
 * one letter, a sha is longer, which tells where the next commit starts.
 */
function toCommits(
  output: string,
): { sha: string; subject: string; addedFiles: string[] }[] {
  const tokens = output.split('\0');
  const commits: { sha: string; subject: string; addedFiles: string[] }[] = [];
  let index = 0;
  while (index < tokens.length) {
    const sha = (tokens[index] ?? '').replace(/^\n/, '');
    if (sha === '') break;
    const commit = {
      sha,
      subject: tokens[index + 1] ?? '',
      addedFiles: [] as string[],
    };
    commits.push(commit);
    index += 2;
    while ((tokens[index] ?? '').replace(/^\n/, '').length === 1) {
      const path = tokens[index + 1] ?? '';
      if (tokens[index]?.endsWith('A') === true) commit.addedFiles.push(path);
      index += 2;
    }
  }
  return commits;
}

/** The entries of NUL-separated output. */
function toEntries(output: string): string[] {
  return output.split('\0').filter(Boolean);
}
