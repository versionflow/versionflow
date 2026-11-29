export type PublishSnapshotFlags = {
  packages?: string[];
  registry?: string;
  tag?: string;
  dryRun?: boolean;
  yes?: boolean;
  reportFile?: string;
};
