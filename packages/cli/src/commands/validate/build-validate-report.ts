import type { ValidationProblemGroup } from '../../shared/types/validation-problem-group.js';
import { stripVTControlCharacters } from 'node:util';
import { toReportFilePath } from '../../domain/reports/index.js';

/**
 * The `validate --json` document. A public contract: additions are
 * non-breaking, renames and removals are breaking.
 */
type ValidateReport = {
  valid: boolean;
  problems: ValidateReportProblem[];
};

type ValidateReportProblem = {
  /** Relative to the workspace root, `/`-separated. */
  file: string;
  /** Plain text, no terminal color codes. */
  message: string;
  /**
   * Dot-separated path inside the file's data, e.g. `packages` or
   * `releaseFlows.stable.include`. Omitted when the problem is about the file
   * as a whole.
   */
  path?: string;
};

/**
 * Map the problems `runValidate` found to the `validate --json` document.
 * Pure: everything it reports comes from its arguments.
 *
 * @param input.workspaceRoot File paths are reported relative to it
 */
export function buildValidateReport(input: {
  problemGroups: ValidationProblemGroup[];
  workspaceRoot: string;
}): ValidateReport {
  const toRelativeFile = (absoluteFilePath: string) =>
    toReportFilePath(input.workspaceRoot, absoluteFilePath);

  const problems = input.problemGroups.flatMap((group) => {
    const file = toRelativeFile(group.fileAbsolutePath);

    return group.problems.map((problem): ValidateReportProblem => {
      // Messages are written for the terminal and may carry color codes
      const message = stripVTControlCharacters(problem.message);

      if (problem.location?.kind === 'json') {
        return { file, message, path: problem.location.value };
      }

      if (problem.location?.kind === 'file') {
        return {
          file,
          message: `${message} in ${toRelativeFile(problem.location.value)}`,
        };
      }

      return { file, message };
    });
  });

  return { valid: problems.length === 0, problems };
}
