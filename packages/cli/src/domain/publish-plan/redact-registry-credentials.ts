import { redactRegistryCredentialsInMessage } from './redact-registry-credentials-in-message.js';

const LEADING_CREDENTIALS = /^[^\s/?#@:]+:[^\s/?#]*@/;

/**
 * One registry value without its username and password, for anything shown
 * or written to a report. `value` is a single registry setting (from npm
 * config, `publishConfig`, a flag or the config file), never a longer text. A
 * URL with credentials (`https://user:password@host/`) comes back as the URL
 * without them. A value that is not a URL loses what stands between `//` and
 * the last `@` of its host, and a `user:password@` it starts with. A value
 * without credentials is returned unchanged.
 */
export function redactRegistryCredentials(value: string): string {
  if (URL.canParse(value)) {
    const parsed = new URL(value);

    if (parsed.username !== '' || parsed.password !== '') {
      parsed.username = '';
      parsed.password = '';

      return parsed.toString();
    }
  }

  return redactRegistryCredentialsInMessage(value).replace(
    LEADING_CREDENTIALS,
    '',
  );
}
