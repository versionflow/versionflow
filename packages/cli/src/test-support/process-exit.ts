/** Thrown by a mocked `process.exit`, so a test can assert the exit code. */
export class ProcessExit extends Error {
  constructor(readonly code: unknown) {
    super(`process.exit(${String(code)})`);
  }
}
