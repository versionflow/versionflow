import type { PublishInputs } from '../../domain/inputs/index.js';
import { identifyPublishCommit } from '../../domain/publish-target/index.js';
import { summarizePublishReport } from '../../domain/reports/index.js';
import type { CliRunner } from '../../shared/types/cli-runner.js';
import type { GitClient } from '../../shared/types/git-client.js';
import type { GitHubClient } from '../../shared/types/github-client.js';
import type { PublishEvent } from '../../shared/types/publish-event.js';
import { compareRelease } from './compare-release.js';
import type { PublishResult } from './publish-result.js';

/**
 * Publishes the checked-out commit once the event and the history allow it, and
 * pushes the tags the CLI created, also those of a publish that failed
 * part-way. A problem it expects is a result with `failed`; a git command or API
 * call that fails before the publish rejects.
 */
export async function runPublish(input: {
  inputs: PublishInputs;
  event: PublishEvent;
  reportFile: string;
  git: GitClient;
  github: GitHubClient;
  cli: CliRunner;
}): Promise<PublishResult> {
  const { inputs, reportFile, git, github, cli } = input;
  const { baseBranch, branch, publishFrom } = inputs;

  const head = await git.resolveCommit('HEAD');
  if (head === undefined) return refuse(['No commit is checked out.']);

  let event = input.event;
  let target = identifyPublishCommit({ ...inputs, event, head });
  if (
    target.ok &&
    publishFrom === 'release-commit' &&
    event.name === 'workflow_dispatch'
  ) {
    const merged = await github.findMergedPullRequestForCommit(head);
    if (merged?.headSha !== head) {
      return refuse([
        'No merged release pull request has this commit as its head.',
      ]);
    }
    event = {
      name: 'pull_request_target',
      action: 'closed',
      merged: true,
      ...merged,
    };
    target = identifyPublishCommit({ ...inputs, event, head });
  }
  if (!target.ok) return refuse(target.reasons);
  const { commit } = target;

  const tip = await git.fetchBranch(baseBranch);
  if (tip === undefined) {
    return refuse([`The branch ${baseBranch} does not exist on the remote.`]);
  }
  if (publishFrom === 'merge-commit') {
    if (!(await git.isOnFirstParentHistory(commit, tip))) {
      return refuse([`The commit to publish is not on ${baseBranch}.`]);
    }
  } else {
    const [parent, ...otherParents] = await git.getParents(commit);
    if (
      parent === undefined ||
      otherParents.length > 0 ||
      !(await git.isOnFirstParentHistory(parent, tip))
    ) {
      return refuse([
        `The release commit is not a single commit on top of ${baseBranch}.`,
      ]);
    }
  }

  await git.switchToLocalBranch(baseBranch);
  const { exitCode, report, output } = await cli.publish({
    flows: inputs.flows,
    reportFile,
  });
  const { published, publishedPackages, createdTags } = summarizePublishReport(
    report ?? { success: false, packages: [], gitTags: [] },
  );
  const tags = await git.pushTags(inputs.pushTags ? createdTags : []);

  const comparison = await compareRelease(git, async () => {
    const pullRequest =
      event.name === 'pull_request_target'
        ? event
        : await github.findMergedPullRequestForCommit(commit);
    // A push of another pull request's merge commit can publish too.
    return pullRequest?.headRef === branch &&
      pullRequest.baseRef === baseBranch &&
      pullRequest.sameRepository
      ? pullRequest
      : undefined;
  });

  const cliFailed = exitCode !== 0 || !report?.success;
  return {
    ...comparison,
    failed: cliFailed || tags.failed.length > 0,
    cliOutput: cliFailed && output !== '' ? output : undefined,
    messages: [
      ...(report ? [] : ['The CLI wrote no publish report that can be read.']),
      ...publishedPackages.map(
        ({ name, version }) => `Published ${name}@${version}.`,
      ),
      ...(!cliFailed && !published ? ['Nothing to publish.'] : []),
      ...tags.pushed.map((name) => `Pushed the tag ${name}.`),
      ...tags.failed.map(
        ({ name, error }) => `Could not push the tag ${name}: ${error}`,
      ),
      ...comparison.messages,
    ],
    published,
    publishedPackages,
    pushedTags: tags.pushed,
    publishedCommit: commit,
    reportFile: report && reportFile,
  };
}

/** The result of a run that stopped before the CLI was called. */
function refuse(messages: string[]): PublishResult {
  return {
    failed: true,
    messages,
    cliOutput: undefined,
    published: false,
    publishedPackages: [],
    pushedTags: [],
    publishedCommit: undefined,
    releaseCommit: undefined,
    cutCommit: undefined,
    treesMatch: undefined,
    pullRequestNumber: undefined,
    reportFile: undefined,
  };
}
