import { describe, expect, test } from 'vitest';

import { formatReportWriteFailure } from '../format-report-write-failure.js';
import { stripAnsi } from '../../../test-support/strip-ansi.js';

describe('formatReportWriteFailure', () => {
  test('shows a report inside the workspace relative to its root, then the reason', () => {
    expect(
      stripAnsi(
        formatReportWriteFailure(
          { reportFilePath: '/repo/out/report.json', reason: 'EACCES' },
          '/repo',
        ),
      ),
    ).toBe('Could not write the publish report to out/report.json: EACCES');
  });

  test('keeps the absolute path of a report outside the workspace', () => {
    expect(
      stripAnsi(
        formatReportWriteFailure(
          { reportFilePath: '/tmp/report.json', reason: 'EACCES' },
          '/repo',
        ),
      ),
    ).toBe('Could not write the publish report to /tmp/report.json: EACCES');
  });
});
