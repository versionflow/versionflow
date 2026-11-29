/**
 * The `validate --json` contract as the e2e suite sees it. Declared here
 * rather than imported because the CLI package exports no types — and
 * asserting against an independent copy is the point of a contract test.
 */
export type ValidateReport = {
  valid: boolean;
  problems: {
    file: string;
    message: string;
    path?: string;
  }[];
};

/**
 * Parse the whole of `validate --json` stdout. Throws if anything but one
 * JSON document is on it.
 */
export function parseValidateReport(stdout: string): ValidateReport {
  return JSON.parse(stdout) as ValidateReport;
}
