/**
 * The unpkg URL of the JSON Schema published with the given version of a
 * package, for the `$schema` key of `config.json`.
 */
export function buildConfigSchemaUrl(identity: {
  name: string;
  version: string;
}): string {
  return `https://unpkg.com/${identity.name}@${identity.version}/schema.json`;
}
