import { buildConfigJsonSchema } from '../src/domain/json-schema/index.js';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';

// Runs after `tsc` via tsx. Writes `schema.json` at the package root so it is
// published as `@versionflow/config/schema.json`.
const OUTPUT_PATH = fileURLToPath(new URL('../schema.json', import.meta.url));

writeFileSync(
  OUTPUT_PATH,
  `${JSON.stringify(buildConfigJsonSchema(), null, 2)}\n`,
  'utf-8',
);
