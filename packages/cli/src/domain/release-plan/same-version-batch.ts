export type SameVersionBatch = {
  flowName: string;
  /** Index within that flow's `sameVersionPackages`, for problem locations. */
  batchIndex: number;
  packages: string[];
};
