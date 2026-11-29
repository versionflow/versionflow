import { stripVTControlCharacters } from 'node:util';

/**
 * Decide whether a failed `yarn npm info` means the package has never been
 * published. Yarn reports every registry failure as `YN0035`, so the code alone
 * says nothing; the HTTP status it prints underneath does:
 *
 *   {"type":"error","name":35,"displayName":"YN0035","data":"Package not found"}
 *   {"type":"error","name":35,"displayName":"YN0035","data":"  Response Code: 404 (Not Found)"}
 *
 * The same lines appear without `--json`, so both streams are searched. Yarn
 * colours those lines whenever `GITHUB_ACTIONS` is set, ignoring `FORCE_COLOR`
 * and `NO_COLOR`, so colour codes are removed before matching.
 */
export function isYarnPackageNotFoundError({
  stdout,
  stderr,
}: {
  stdout: string;
  stderr: string;
}): boolean {
  return `${stdout}\n${stderr}`
    .split('\n')
    .some((line) => /Response Code: 404\b/.test(readableYarnLine(line)));
}

/**
 * One line of Yarn output as the text a person would read: the `data` of a
 * `--json` report line, otherwise the line itself, without colour codes.
 * `--json` escapes the codes (`\u001b[38;5;111m`), so a line is decoded before
 * it is stripped.
 */
function readableYarnLine(line: string): string {
  let text = line;

  try {
    const parsed: unknown = JSON.parse(line);

    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'data' in parsed &&
      typeof parsed.data === 'string'
    ) {
      text = parsed.data;
    }
  } catch {
    // Not a JSON report line: read it as plain text.
  }

  return stripVTControlCharacters(text);
}
