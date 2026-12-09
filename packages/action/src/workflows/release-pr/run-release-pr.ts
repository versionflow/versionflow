import type { ReleasePrInputs } from '../../domain/inputs/index.js';
import {
  mergeReleasePrBody,
  renderReleasePrBody,
} from '../../domain/pr-body/index.js';
import type { ReleasePrBodyInput } from '../../domain/pr-body/index.js';
import { buildReleaseCommitMessage } from '../../domain/release-commit/index.js';
import { findStaleReasons } from '../../domain/staleness/index.js';
import type { CliRunner } from '../../shared/types/cli-runner.js';
import type { GitClient } from '../../shared/types/git-client.js';
import type { GitHubClient } from '../../shared/types/github-client.js';
import type { VersionReport } from '../../shared/types/version-report.js';
import { collectReleaseRange } from './collect-release-range.js';
import { collectStalenessInput } from './collect-staleness-input.js';
import { refreshFrozenPullRequest } from './refresh-frozen-pull-request.js';
import { refreshStatus } from './refresh-status.js';
import type { ReleasePrResult } from './release-pr-result.js';
import { writePullRequest } from './write-pull-request.js';

/**
 * Builds the release of the checked-out commit and creates, updates or closes
 * the release pull request; a frozen one only gets its status and behind count
 * refreshed. A problem it expects is a result with `failed`; a git command or
 * API call that fails otherwise rejects.
 */
export async function runReleasePr(input: {
  inputs: ReleasePrInputs;
  context: { repository: string; serverUrl: string };
  git: GitClient;
  github: GitHubClient;
  cli: CliRunner;
}): Promise<ReleasePrResult> {
  const { inputs, context, git, github, cli } = input;
  const { baseBranch, branch, cut } = inputs;

  const open = await github.findOpenPullRequest({
    head: branch,
    base: baseBranch,
  });
  const result: ReleasePrResult = {
    state: undefined,
    failed: false,
    messages: [],
    cliOutput: undefined,
    pullRequest: open && { number: open.number, url: open.url },
    headSha: undefined,
    cutSha: undefined,
    hasReleases: false,
    packages: [],
  };
  const fail = (messages: string[]): ReleasePrResult => ({
    ...result,
    failed: true,
    messages,
  });

  const head = await git.resolveCommit('HEAD');
  if (head === undefined) return fail(['No commit is checked out.']);
  const tip = await git.fetchBranch(baseBranch);
  if (tip === undefined) {
    return fail([`The branch ${baseBranch} does not exist on the remote.`]);
  }

  if (cut !== undefined && head !== cut) {
    return fail(['The workflow must check out the commit named by `cut`.']);
  }
  if (!(await git.isOnFirstParentHistory(head, tip))) {
    return fail([`The cut is not on ${baseBranch}.`]);
  }

  if (inputs.freeze && open && !open.draft && cut === undefined) {
    return {
      ...result,
      ...(await refreshFrozenPullRequest({
        git,
        github,
        open,
        baseBranch,
        tip,
      })),
    };
  }

  // Read before the build, so that the push notices a branch that moved since.
  const remoteHead = await git.fetchBranch(branch);
  await git.switchToLocalBranch(baseBranch);
  const version = await cli.version({ flows: inputs.flows });
  if (!version.ok) return { ...fail([]), cliOutput: version.output };
  const { report } = version;

  if (!report.hasReleases) {
    if (!open) {
      return { ...result, state: 'none', messages: ['Nothing to release.'] };
    }
    await github.closePullRequest(
      open.number,
      'Nothing is left to release, so this pull request was closed.',
    );
    if (remoteHead !== undefined) await git.deleteRemoteBranch(branch);
    return {
      ...result,
      state: 'closed',
      messages: [
        `Nothing is left to release: closed the release pull request #${String(open.number)}.`,
      ],
      pullRequest: undefined,
    };
  }
  result.hasReleases = true;
  result.packages = listPackages(report);

  const releaseCommit = await git.commitFiles({
    paths: [
      ...report.packageJsonFiles,
      ...report.changelogFiles,
      ...report.flowStateFiles,
    ],
    removedPaths: report.removedChangesetFiles,
    message: buildReleaseCommitMessage({
      subject: inputs.commitMessage,
      cut: head,
    }),
  });

  const newTip = await git.fetchBranch(baseBranch);
  if (newTip === undefined) {
    return fail([`The branch ${baseBranch} does not exist on the remote.`]);
  }
  const staleReasons = findStaleReasons(
    await collectStalenessInput(git, { cut: head, releaseCommit, tip: newTip }),
  );
  if (staleReasons.length > 0) {
    return cut === undefined
      ? { ...result, state: 'superseded', messages: staleReasons }
      : fail(staleReasons);
  }

  // Rendered before the push: a description that does not fit stops the run
  // while the pull request still matches its branch.
  const region = renderReleasePrBody({
    header: inputs.bodyHeader,
    footer: inputs.bodyFooter,
    cut: head,
    baseBranch,
    packages: result.packages,
    changelog: listChangelog(report),
    reservedLength: mergeReleasePrBody(open?.body, '').length,
    ...(await collectReleaseRange({
      git,
      github,
      context,
      branch,
      baseBranch,
      cut: head,
      tip: newTip,
    })),
  });
  if (!region.ok) return fail(region.problems);

  const isUnchanged =
    remoteHead !== undefined &&
    (await isSameCommit(git, remoteHead, releaseCommit));
  if (isUnchanged) {
    if ((await git.fetchBranch(branch)) !== remoteHead) {
      return fail([
        `The remote branch "${branch}" is not at the commit this run read.`,
      ]);
    }
  } else {
    const push = await git.pushBranch({
      branch,
      expectedRemoteSha: remoteHead,
    });
    if (!push.ok) return fail([push.reason]);
  }

  const pullRequest = await writePullRequest({
    github,
    open,
    inputs,
    body: mergeReleasePrBody(open?.body, region.value),
  });
  const headSha = isUnchanged ? remoteHead : releaseCommit;
  await refreshStatus({ git, github, baseBranch, headSha, tip: newTip });

  const name = `the release pull request #${String(pullRequest.number)}`;
  const written = { ...result, pullRequest, headSha, cutSha: head };
  if (!open) {
    return { ...written, state: 'created', messages: [`Created ${name}.`] };
  }
  return isUnchanged
    ? {
        ...written,
        state: 'unchanged',
        messages: [`The branch of ${name} is already up to date.`],
      }
    : { ...written, state: 'updated', messages: [`Updated ${name}.`] };
}

async function isSameCommit(
  git: GitClient,
  left: string,
  right: string,
): Promise<boolean> {
  const describe = async (commit: string) =>
    JSON.stringify([
      await git.getParents(commit),
      await git.getTree(commit),
      await git.getMessage(commit),
    ]);
  return (await describe(left)) === (await describe(right));
}

function listPackages(report: VersionReport): ReleasePrResult['packages'] {
  return report.flows.flatMap((flow) =>
    flow.packagesToRelease.map(({ name, currentVersion, newVersion }) => ({
      name,
      flow: flow.name,
      currentVersion,
      newVersion,
    })),
  );
}

/** The changesets of each released package that belong in its changelog. */
function listChangelog(report: VersionReport): ReleasePrBodyInput['changelog'] {
  return report.flows.flatMap((flow) =>
    flow.packagesToRelease.map(({ name, newVersion }) => ({
      package: name,
      version: newVersion,
      entries: flow.pendingChangesets.flatMap((changeset) =>
        changeset.excludeFromChangelog ||
        changeset.changelogCategoryLabel === undefined ||
        !changeset.packages.includes(name)
          ? []
          : [
              {
                label: changeset.changelogCategoryLabel,
                message: changeset.message,
              },
            ],
      ),
    })),
  );
}
