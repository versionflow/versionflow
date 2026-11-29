import { readFile, readdir } from 'node:fs/promises';

import type { BuiltFixture } from '../fixture/build-fixture.js';
import type { CliResult } from '../run-cli.js';
import type { FlowState } from '@versionflow/config';

import path from 'node:path';
import yaml from 'js-yaml';
import { runCli } from '../run-cli.js';
import { runGit } from '../fixture/run-git.js';

export type Repo = {
  dir: string;
  scope: string;
  packageName(shortName: string): string;
  run(
    args: string[],
    env?: Record<string, string | undefined>,
  ): Promise<CliResult>;
  version(shortName: string): Promise<string>;
  pkgJson(shortName: string): Promise<Record<string, unknown>>;
  changelog(shortName: string): Promise<string>;
  flowState(flowName: string): Promise<FlowState>;
  changesets(flowName: string): Promise<string[]>;
  readChangesets(flowName: string): Promise<ChangesetFile[]>;
  snapshot(): Promise<Record<string, string>>;
  checkout(branch: string): Promise<void>;
  git(args: string[]): Promise<string>;
};

export type ChangesetFile = {
  fileName: string;
  /** As written: `packages` holds real (scoped) names, not short names. */
  frontMatter: Record<string, unknown>;
  message: string;
};

const IGNORED_DIRECTORIES = new Set(['.git', 'node_modules', '.npm-cache']);

function isEnoent(error: unknown): boolean {
  return (
    error instanceof Error &&
    'code' in error &&
    (error as NodeJS.ErrnoException).code === 'ENOENT'
  );
}

async function readTree(
  root: string,
  current: string,
  into: Record<string, string>,
): Promise<void> {
  const entries = await readdir(current, { withFileTypes: true });

  for (const entry of entries) {
    if (IGNORED_DIRECTORIES.has(entry.name)) {
      continue;
    }

    const absolutePath = path.join(current, entry.name);

    if (entry.isDirectory()) {
      await readTree(root, absolutePath, into);
      continue;
    }

    into[path.relative(root, absolutePath)] = await readFile(
      absolutePath,
      'utf-8',
    );
  }
}

const FRONT_MATTER_PATTERN = /^---\n([\s\S]*?)---\n([\s\S]*)$/;

async function listChangesetFileNames(flowDir: string): Promise<string[]> {
  try {
    const entries = await readdir(flowDir);
    return entries.filter((name) => name.endsWith('.md')).sort();
  } catch (error) {
    if (isEnoent(error)) {
      return [];
    }
    throw error;
  }
}

function parseChangesetFile(fileName: string, contents: string): ChangesetFile {
  const match = FRONT_MATTER_PATTERN.exec(contents);

  if (!match) {
    throw new Error(`Changeset "${fileName}" has no front matter block.`);
  }

  return {
    fileName,
    frontMatter: yaml.load(match[1] ?? '') as Record<string, unknown>,
    message: (match[2] ?? '').trim(),
  };
}

export function createRepoFrom(fixture: BuiltFixture): Repo {
  const packagePath = (shortName: string, ...rest: string[]) =>
    path.join(fixture.packageDir(shortName), ...rest);

  return {
    dir: fixture.dir,
    scope: fixture.scope,
    packageName: (shortName) => fixture.packageName(shortName),

    run: (args, env) => runCli(args, { cwd: fixture.dir, env }),

    async version(shortName) {
      const manifest = JSON.parse(
        await readFile(packagePath(shortName, 'package.json'), 'utf-8'),
      ) as { version: string };

      return manifest.version;
    },

    async pkgJson(shortName) {
      return JSON.parse(
        await readFile(packagePath(shortName, 'package.json'), 'utf-8'),
      ) as Record<string, unknown>;
    },

    async changelog(shortName) {
      try {
        return await readFile(packagePath(shortName, 'CHANGELOG.md'), 'utf-8');
      } catch (error) {
        if (isEnoent(error)) {
          return '';
        }
        throw error;
      }
    },

    async flowState(flowName) {
      return JSON.parse(
        await readFile(
          path.join(fixture.dir, '.versionflow', flowName, 'state.json'),
          'utf-8',
        ),
      ) as FlowState;
    },

    async changesets(flowName) {
      return listChangesetFileNames(
        path.join(fixture.dir, '.versionflow', flowName),
      );
    },

    async readChangesets(flowName) {
      const flowDir = path.join(fixture.dir, '.versionflow', flowName);
      const fileNames = await listChangesetFileNames(flowDir);

      return Promise.all(
        fileNames.map(async (fileName) =>
          parseChangesetFile(
            fileName,
            await readFile(path.join(flowDir, fileName), 'utf-8'),
          ),
        ),
      );
    },

    async snapshot() {
      const tree: Record<string, string> = {};
      await readTree(fixture.dir, fixture.dir, tree);
      return tree;
    },

    async checkout(branch) {
      await runGit(fixture.dir, ['checkout', '-q', '-b', branch]);
    },

    git: (args) => runGit(fixture.dir, args),
  };
}
