import { rejectProtoKey } from './reject-proto-key.js';
import z from 'zod';

const releaseStageStateSchema = z.strictObject({
  releasedChangesets: z.array(z.string()),
});

export const flowStateSchema = z.strictObject({
  stages: rejectProtoKey(
    '"__proto__" is a reserved name and cannot be used for prerelease stage name',
    z.record(z.string(), releaseStageStateSchema),
  ).optional(),
});
