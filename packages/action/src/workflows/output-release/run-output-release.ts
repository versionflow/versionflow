import path from 'node:path';
import {
  OUTPUT_FILES,
  buildOutputCommitMessage,
  compareVersions,
  findMajorTag,
  planOutputRelease,
} from '../../domain/output-release/index.js';
import type { GitClient } from '../../shared/types/git-client.js';
import type { OutputReleaseResult } from './output-release-result.js';

const BRANCH = 'main';
const EXACT_TAG_PATTERN = /^v\d+\.\d+\.\d+$/;

type RemoteTag = { name: string; sha: string };

/**
 * Releases `version` of the action to the output repository at `outputUrl`, or
 * in `plan` mode only says what it would do. A release copies every file of
 * `OUTPUT_FILES` into `outputDirectory` before anything is pushed, then pushes
 * one commit on `main`, its exact tag `v<version>` (never moved) and the major
 * tag. A released version gets only its major tag repaired. A problem it
 * expects is a result with `failed`; a git call or a copy that throws rejects.
 */
export async function runOutputRelease(input: {
  mode: 'plan' | 'apply';
  packageName: string;
  version: string;
  outputUrl: string;
  sourceRepositoryUrl: string;
  packageDirectory: string;
  outputDirectory: string;
  workspace: GitClient;
  source: GitClient;
  output: GitClient;
  copyFile(from: string, to: string): void;
}): Promise<OutputReleaseResult> {
  const { mode, packageName, version, workspace, source, output } = input;
  const result: OutputReleaseResult = {
    failed: false,
    state: undefined,
    version,
    sourceCommit: undefined,
    messages: [],
    warnings: [],
  };

  await output.init(input.outputUrl);
  const tags = await output.listRemoteTags();
  const plan = planOutputRelease({
    version,
    tags: tags.map(({ name }) => name),
  });

  if (plan.state === 'invalid') {
    return { ...result, failed: true, messages: [plan.problem] };
  }
  if (plan.state === 'skip') {
    return { ...result, state: 'skip', warnings: [plan.reason] };
  }
  if (plan.state === 'released') {
    const released = { ...result, state: 'released' as const };
    if (mode === 'plan') {
      return { ...released, messages: [`v${version} is already released.`] };
    }
    return {
      ...released,
      ...(await moveMajorTag({ output, version, tags, created: undefined })),
    };
  }

  const sourceTag = `${packageName}@${version}`;
  const sourceCommit = await workspace.resolveCommit(`refs/tags/${sourceTag}`);
  const releasing = { ...result, state: 'release' as const, sourceCommit };
  if (sourceCommit === undefined) {
    return {
      ...releasing,
      failed: true,
      messages: [
        `The tag ${sourceTag} does not exist in this repository. Run the publish job first.`,
      ],
    };
  }
  if (mode === 'plan') {
    return { ...releasing, messages: [`v${version} is not released yet.`] };
  }
  if ((await source.resolveCommit('HEAD')) !== sourceCommit) {
    return {
      ...releasing,
      failed: true,
      messages: [`The source checkout is not at the commit of ${sourceTag}.`],
    };
  }

  const parent = await output.fetchBranch(BRANCH);
  for (const { from, to } of OUTPUT_FILES) {
    input.copyFile(
      path.join(input.packageDirectory, from),
      path.join(input.outputDirectory, to),
    );
  }
  const commit = await output.commitWorkTree({
    message: buildOutputCommitMessage({
      version,
      sourceUrl: `${input.sourceRepositoryUrl}/commit/${sourceCommit}`,
    }),
    parent,
  });
  const push = await output.pushBranch({
    branch: BRANCH,
    expectedRemoteSha: parent,
  });
  if (!push.ok) return { ...releasing, failed: true, messages: [push.reason] };

  const exactTag = `v${version}`;
  await output.setRemoteTag({ name: exactTag, commit, force: false });
  const major = await moveMajorTag({
    output,
    version,
    tags: [...tags, { name: exactTag, sha: commit }],
    created: commit,
  });
  return {
    ...releasing,
    failed: major.failed,
    messages: [`Released ${exactTag} from ${sourceCommit}.`, ...major.messages],
  };
}

/**
 * Points the major tag of `version` at the highest exact tag of that major in
 * `tags` (the remote tags as they are now) when it is missing or elsewhere,
 * fetching that commit first unless it is `created`, the one this run made.
 */
async function moveMajorTag(input: {
  output: GitClient;
  version: string;
  tags: RemoteTag[];
  created: string | undefined;
}): Promise<{ failed: boolean; messages: string[] }> {
  const { output, version, tags, created } = input;
  const major = findMajorTag({ version, tags });
  if (major === undefined) return { failed: false, messages: [] };
  const current = tags.find(({ name }) => name === major.name);
  if (current?.sha === major.sha) return { failed: false, messages: [] };

  // The highest exact tag of the major, which is at `major.sha`.
  const target =
    tags
      .filter(
        ({ name, sha }) =>
          sha === major.sha &&
          EXACT_TAG_PATTERN.test(name) &&
          name.startsWith(`${major.name}.`),
      )
      .map(({ name }) => name)
      .sort((left, right) => compareVersions(right.slice(1), left.slice(1)))
      .at(0) ?? `v${version}`;
  if (major.sha !== created && !(await output.fetchCommit(major.sha))) {
    return {
      failed: true,
      messages: [
        `The commit of ${target} could not be fetched from the output repository.`,
      ],
    };
  }
  await output.setRemoteTag({
    name: major.name,
    commit: major.sha,
    force: true,
  });
  return { failed: false, messages: [`Moved ${major.name} to ${target}.`] };
}
