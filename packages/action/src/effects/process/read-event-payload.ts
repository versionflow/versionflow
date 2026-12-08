import { readJsonFile } from '../fs/index.js';

/** Reads the JSON payload of the event that started the run. */
export function readEventPayload(path: string): unknown {
  return readJsonFile(path);
}
