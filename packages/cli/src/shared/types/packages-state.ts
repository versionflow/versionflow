import type { PackageJSON } from '@manypkg/tools';

type PackageDetails = {
  packageJson: PackageJSON;
  /**
   * One entry per dependency name, holding an edge for every field
   * (`dependencies`, `devDependencies`, ...) that lists it, in that order.
   */
  dependencies: Record<string, DependencyDetails[]>;
  dependents?: string[];
  absoluteDirPath: string;
};

export type PackagesState = {
  [key: string]: PackageDetails;
};

export type DependencyDetails = {
  versionSpecifier: string;
  type: DependencyType;
};

export type DependencyType = 'prod' | 'dev' | 'peer' | 'optional';
