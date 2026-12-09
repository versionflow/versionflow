/** What the action reads from the `publish --report-file` document. */
export type PublishReport = {
  success: boolean;
  packages: {
    name: string;
    flow: string;
    version: string;
    tag?: string;
    outcome:
      | 'published'
      | 'failed'
      | 'skipped'
      | 'pending'
      | 'alreadyPublished';
  }[];
  gitTags: {
    name: string;
    commit: string;
    outcome: 'created' | 'pending' | 'alreadyExists' | 'conflict' | 'failed';
  }[];
};
