import z from 'zod';

export const versionBumpTypeSchema = z.enum(['patch', 'minor', 'major'], {
  error: 'Must be one of the following: "patch", "minor", "major"',
});
