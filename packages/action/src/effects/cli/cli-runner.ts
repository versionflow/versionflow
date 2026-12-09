import type { PublishReport } from '../../shared/types/publish-report.js';
import type { VersionReport } from './version-report.js';

/** `output` is what the CLI printed: stdout followed by stderr. */
export type CliRunner = {
  version(input: {
    flows: string[] | undefined;
  }): Promise<
    { ok: true; report: VersionReport } | { ok: false; output: string }
  >;
  publish(input: { flows: string[] | undefined; reportFile: string }): Promise<{
    exitCode: number;
    report: PublishReport | undefined;
    output: string;
  }>;
};
