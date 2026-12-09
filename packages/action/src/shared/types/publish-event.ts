/** The event that started a publish run. */
export type PublishEvent =
  | { name: 'push' }
  | { name: 'workflow_dispatch' }
  | {
      name: 'pull_request_target';
      action: string;
      merged: boolean;
      number: number;
      headRef: string;
      headSha: string;
      baseRef: string;
      mergeCommitSha: string | undefined;
      /** Whether the head branch is in the repository of the base branch. */
      sameRepository: boolean;
    }
  | { name: 'other'; eventName: string };
