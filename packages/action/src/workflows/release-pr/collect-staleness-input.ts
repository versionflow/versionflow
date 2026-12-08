import type { StalenessInput } from '../../domain/staleness/index.js';
import type { GitClient } from '../../shared/types/git-client.js';

const FLOW_DIRECTORY = /^\.versionflow\/[^/]+(?=\/)/;
const FLOW_STATE_FILE = /^\.versionflow\/[^/]+\/state\.json$/;
const PACKAGE_JSON_FILE = /(^|\/)package\.json$/;

/**
 * Reads what the release commit consumed and wrote, as it is at its cut and at
 * the tip of the base branch.
 */
export async function collectStalenessInput(
  git: GitClient,
  input: { cut: string; releaseCommit: string; tip: string },
): Promise<StalenessInput> {
  const { cut, releaseCommit, tip } = input;
  const changedFiles = await git.listChangedFiles(cut, releaseCommit);
  const changedPaths = changedFiles.map(({ path }) => path);

  const flowDirectories = new Set(
    changedPaths.flatMap((path) => FLOW_DIRECTORY.exec(path)?.[0] ?? []),
  );
  const changesets: StalenessInput['changesets'] = [];
  for (const directory of flowDirectories) {
    for (const path of await git.listFiles(cut, directory)) {
      if (!path.endsWith('.md')) continue;
      const [atCut, atTip] = await Promise.all([
        git.readFile(cut, path),
        git.readFile(tip, path),
      ]);
      if (atCut !== undefined) changesets.push({ path, atCut, atTip });
    }
  }

  const versions: StalenessInput['versions'] = [];
  for (const path of changedPaths) {
    if (!PACKAGE_JSON_FILE.test(path)) continue;
    const [atCut, released, atTip] = (
      await Promise.all([
        git.readFile(cut, path),
        git.readFile(releaseCommit, path),
        git.readFile(tip, path),
      ])
    ).map(parseVersion);
    if (atCut === undefined || atCut === released) continue;
    versions.push({ path, atCut, atTip });
  }

  const flowStates: StalenessInput['flowStates'] = [];
  for (const path of changedPaths) {
    if (!FLOW_STATE_FILE.test(path)) continue;
    const [atCut, atTip] = await Promise.all([
      git.readFile(cut, path),
      git.readFile(tip, path),
    ]);
    flowStates.push({ path, atCut, atTip });
  }

  return { changesets, versions, flowStates };
}

/** The `version` of a package.json, or `undefined` when it has none or is not JSON. */
function parseVersion(contents: string | undefined): string | undefined {
  if (contents === undefined) return undefined;
  try {
    const manifest: unknown = JSON.parse(contents);
    return typeof manifest === 'object' &&
      manifest !== null &&
      'version' in manifest &&
      typeof manifest.version === 'string'
      ? manifest.version
      : undefined;
  } catch {
    return undefined;
  }
}
