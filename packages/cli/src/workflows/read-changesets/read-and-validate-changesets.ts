import type { Changeset } from '../../shared/types/changeset.js';
import type { PackagesState } from '../../shared/types/packages-state.js';
import type { CommonProblem, VersionflowConfig } from '@versionflow/config';
import path from 'node:path';
import {
  parseChangeset,
  validateChangesetPackages,
  validateChangesetSchema,
} from '../../domain/changesets/index.js';
import { readTextFile } from '../../effects/fs/index.js';

export async function readAndValidateChangesets(
  config: VersionflowConfig,
  readPackages: () => Promise<PackagesState>,
  changesetAbsolutePaths: string[],
): Promise<{
  changesets: Changeset[];
  validationErrorsByFile: Record<string, CommonProblem[]>;
}> {
  const changesets: Changeset[] = [];
  const validationErrorsByFile: Record<string, CommonProblem[]> = {};

  for (const changesetAbsolutePath of changesetAbsolutePaths) {
    validationErrorsByFile[changesetAbsolutePath] = [];

    try {
      const text = await readTextFile(changesetAbsolutePath);
      const maybeChangeset = parseChangeset(text, changesetAbsolutePath);

      if ('problem' in maybeChangeset) {
        validationErrorsByFile[changesetAbsolutePath].push(
          maybeChangeset.problem,
        );
        continue;
      }

      const flowName = path.basename(path.dirname(changesetAbsolutePath));

      const schemaResult = validateChangesetSchema(
        config,
        maybeChangeset.frontMatter,
        flowName,
      );

      if ('problems' in schemaResult) {
        validationErrorsByFile[changesetAbsolutePath].push(
          ...schemaResult.problems,
        );
        continue;
      }

      const packagesState = await readPackages();
      const packageProblems = validateChangesetPackages(
        schemaResult.changesetFrontMatter,
        schemaResult.flowConfig,
        flowName,
        packagesState,
      );

      if (packageProblems.length > 0) {
        validationErrorsByFile[changesetAbsolutePath].push(...packageProblems);
      } else {
        changesets.push({
          ...schemaResult.changesetFrontMatter,
          message: maybeChangeset.message,
          absoluteFilePath: changesetAbsolutePath,
        });
      }
    } catch (error) {
      if (error instanceof Error) {
        validationErrorsByFile[changesetAbsolutePath].push({
          message: error.message,
        });
      } else {
        throw error;
      }
    }
  }

  return { changesets, validationErrorsByFile };
}
