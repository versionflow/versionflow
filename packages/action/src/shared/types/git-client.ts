/**
 * Git operations on the repository whose root is the client's `cwd`; `origin`
 * is the remote and paths are relative to the root.
 */
export type GitClient = {
  resolveCommit(ref: string): Promise<string | undefined>;
  /** Fetches `origin/<branch>`; its sha, or `undefined` when the branch does not exist. */
  fetchBranch(branch: string): Promise<string | undefined>;
  fetchCommit(sha: string): Promise<boolean>;
  isOnFirstParentHistory(commit: string, tip: string): Promise<boolean>;
  getParents(commit: string): Promise<string[]>;
  getMessage(commit: string): Promise<string>;
  getTree(commit: string): Promise<string>;
  readFile(commit: string, path: string): Promise<string | undefined>;
  listFiles(commit: string, directory: string): Promise<string[]>;
  listChangedFiles(
    from: string,
    to: string,
  ): Promise<{ path: string; status: 'added' | 'modified' | 'deleted' }[]>;
  /** The number of commits of `from..to` on the first-parent line. */
  countFirstParentCommits(from: string, to: string): Promise<number>;
  /** Commits of `from..to` on the first-parent line, oldest first. */
  listFirstParentCommits(
    from: string,
    to: string,
  ): Promise<{ sha: string; subject: string; addedFiles: string[] }[]>;
  /** Points the local branch at HEAD, creating it if needed, and switches to it. */
  switchToLocalBranch(name: string): Promise<void>;
  /** Commits exactly these paths on top of HEAD and returns the new sha. */
  commitFiles(input: {
    paths: string[];
    removedPaths: string[];
    message: string;
  }): Promise<string>;
  /** Pushes HEAD to `origin/<branch>` only if the remote head is `expectedRemoteSha` (`undefined`: the branch must not exist). */
  pushBranch(input: {
    branch: string;
    expectedRemoteSha: string | undefined;
  }): Promise<{ ok: true } | { ok: false; reason: string }>;
  deleteRemoteBranch(branch: string): Promise<void>;
  /** Makes the client's directory a repository on an unborn `main` whose `origin` is `remoteUrl`. */
  init(remoteUrl: string): Promise<void>;
  /** The tags of `origin` and the commit each points at; an annotated tag gives its commit. */
  listRemoteTags(): Promise<{ name: string; sha: string }[]>;
  /**
   * Commits every file of the work tree, and nothing else, as one commit whose only
   * parent is `parent` (`undefined`: none), points HEAD at it and returns its sha.
   * The tree may equal the parent's.
   */
  commitWorkTree(input: {
    message: string;
    parent: string | undefined;
  }): Promise<string>;
  /**
   * Points the tag `name` of `origin` at `commit`, which must be in the local
   * repository. Without `force`, a tag that exists at another commit is left
   * alone and the call rejects.
   */
  setRemoteTag(input: {
    name: string;
    commit: string;
    force: boolean;
  }): Promise<void>;
  pushTags(
    names: string[],
  ): Promise<{ pushed: string[]; failed: { name: string; error: string }[] }>;
};
