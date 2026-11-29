// `yarn npm info --json` output for a package the registry has never seen.
export const YARN_PACKAGE_NOT_FOUND_STDOUT = [
  '{"type":"error","name":35,"displayName":"YN0035","indent":"","data":"Package not found"}',
  '{"type":"error","name":35,"displayName":"YN0035","indent":"","data":"  Response Code: 404 (Not Found)"}',
  '{"type":"error","name":35,"displayName":"YN0035","indent":"","data":"  Request Method: GET"}',
  '',
].join('\n');
