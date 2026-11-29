import { describe, expect, test } from 'vitest';

import { YARN_PACKAGE_NOT_FOUND_STDOUT } from './yarn-package-not-found-stdout.js';
import { isYarnPackageNotFoundError } from '../is-yarn-package-not-found-error.js';

// The same output on GitHub Actions, where Yarn forces colours on whatever
// FORCE_COLOR / NO_COLOR say. `--json` escapes the ANSI codes inside `data`.
const COLOURED_JSON = [
  '{"type":"error","name":35,"displayName":"YN0035","indent":"","data":"Package not found"}',
  '{"type":"error","name":35,"displayName":"YN0035","indent":"","data":"  \\u001b[38;5;111mResponse Code\\u001b[39m: \\u001b[38;5;220m404\\u001b[39m (Not Found)"}',
  '{"type":"error","name":35,"displayName":"YN0035","indent":"","data":"  \\u001b[38;5;111mRequest Method\\u001b[39m: GET"}',
  '{"type":"error","name":35,"displayName":"YN0035","indent":"","data":"  \\u001b[38;5;111mRequest URL\\u001b[39m: \\u001b[38;5;170mhttp://127.0.0.1:39695/@vf-055a3f7d%2fapp\\u001b[39m"}',
  '',
].join('\n');

// Without `--json` the codes reach the stream raw.
const COLOURED_TEXT = [
  '➤ YN0035: Package not found',
  '➤ YN0035:   \u001b[38;5;111mResponse Code\u001b[39m: \u001b[38;5;220m404\u001b[39m (Not Found)',
  '',
].join('\n');

describe('isYarnPackageNotFoundError', () => {
  test('recognises a 404 in uncoloured JSON output', () => {
    expect(
      isYarnPackageNotFoundError({
        stdout: YARN_PACKAGE_NOT_FOUND_STDOUT,
        stderr: '',
      }),
    ).toBe(true);
  });

  test('recognises a 404 in coloured JSON output', () => {
    expect(
      isYarnPackageNotFoundError({ stdout: COLOURED_JSON, stderr: '' }),
    ).toBe(true);
  });

  test('recognises a 404 in coloured plain-text output on stderr', () => {
    expect(
      isYarnPackageNotFoundError({ stdout: '', stderr: COLOURED_TEXT }),
    ).toBe(true);
  });

  test('rejects other registry failures, coloured or not', () => {
    expect(
      isYarnPackageNotFoundError({
        stdout:
          '{"type":"error","name":35,"displayName":"YN0035","indent":"","data":"  Response Code: 403 (Forbidden)"}\n',
        stderr: '',
      }),
    ).toBe(false);
    expect(
      isYarnPackageNotFoundError({
        stdout:
          '{"type":"error","name":35,"displayName":"YN0035","indent":"","data":"  \\u001b[38;5;111mResponse Code\\u001b[39m: \\u001b[38;5;220m403\\u001b[39m (Forbidden)"}\n',
        stderr: '',
      }),
    ).toBe(false);
    expect(
      isYarnPackageNotFoundError({
        stdout:
          '{"type":"error","name":1,"displayName":"YN0001","indent":"","data":"RequestError: connect ECONNREFUSED 127.0.0.1:1"}\n',
        stderr: '',
      }),
    ).toBe(false);
  });
});
