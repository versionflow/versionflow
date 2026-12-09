import type { ReleasePrInputs } from '../../domain/inputs/index.js';
import type { GitHubClient } from '../../shared/types/github-client.js';
import type { PullRequest } from '../../shared/types/pull-request.js';

/**
 * Creates the release pull request, or updates `open` where its title or
 * description differs, and adds the labels. A run that names a cut leaves the
 * pull request ready for review.
 */
export async function writePullRequest(input: {
  github: GitHubClient;
  open: PullRequest | undefined;
  inputs: ReleasePrInputs;
  body: string;
}): Promise<{ number: number; url: string }> {
  const { github, open, inputs, body } = input;
  const { title, cut, labels } = inputs;
  const { number, url } =
    open ??
    (await github.createPullRequest({
      head: inputs.branch,
      base: inputs.baseBranch,
      title,
      body,
      draft: cut === undefined && (inputs.freeze || inputs.draft),
    }));
  if (open && (open.title !== title || open.body !== body)) {
    await github.updatePullRequest(number, { title, body });
  }
  if (open?.draft && cut !== undefined) {
    await github.markReadyForReview(open.nodeId);
  }
  if (labels.length > 0) await github.addLabels(number, labels);
  return { number, url };
}
