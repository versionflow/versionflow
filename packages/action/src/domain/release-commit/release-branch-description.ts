export type ReleaseBranchDescription =
  | { ok: true; cut: string }
  | { ok: false; reason: string };
