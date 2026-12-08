import type { PublishReport } from '../../shared/types/publish-report.js';

/** What one publish run itself released: published packages and new tags. */
export function summarizePublishReport(report: PublishReport): {
  published: boolean;
  publishedPackages: {
    name: string;
    version: string;
    tag: string | undefined;
    flow: string;
  }[];
  createdTags: string[];
} {
  const publishedPackages = report.packages
    .filter((entry) => entry.outcome === 'published')
    .map(({ name, version, tag, flow }) => ({ name, version, tag, flow }));
  return {
    published: publishedPackages.length > 0,
    publishedPackages,
    createdTags: report.gitTags
      .filter((gitTag) => gitTag.outcome === 'created')
      .map((gitTag) => gitTag.name),
  };
}
