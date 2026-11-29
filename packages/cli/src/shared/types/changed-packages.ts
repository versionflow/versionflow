export type ChangedPackages = {
  packageNames: Set<string>;
  /** Undefined when no base could be diffed; the result is then uncommitted-only. */
  baseRef: string | undefined;
};
