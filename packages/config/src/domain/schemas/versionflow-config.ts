import type { changePresetSchema } from './change-preset-schema.js';
import type { configSchema } from './config-schema.js';
import type { prereleaseStageSchema } from './prerelease-stage-schema.js';
import type { releaseFlowSchema } from './release-flow-schema.js';
import type { snapshotConfigSchema } from './snapshot-config-schema.js';
import type { versionBumpTypeSchema } from './version-bump-type-schema.js';

import type z from 'zod';

export type VersionflowConfig = z.infer<typeof configSchema>;
export type ReleaseFlow = z.infer<typeof releaseFlowSchema>;
export type PrereleaseStage = z.infer<typeof prereleaseStageSchema>;
export type VersionBumpType = z.infer<typeof versionBumpTypeSchema>;
export type ChangePreset = z.infer<typeof changePresetSchema>;
export type SnapshotConfig = z.infer<typeof snapshotConfigSchema>;
