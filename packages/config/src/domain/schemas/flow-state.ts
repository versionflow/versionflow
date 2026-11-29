import type { flowStateSchema } from './flow-state-schema.js';
import type z from 'zod';

export type FlowState = z.infer<typeof flowStateSchema>;
