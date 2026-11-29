const AUTHORITY_CREDENTIALS = /\/\/[^\s/?#]*@/g;

/**
 * A message without the usernames and passwords of the URLs in it, for
 * anything shown or written to a report. In every URL authority, what stands
 * between `//` and the last `@` of the host is removed
 * (`https://user:password@host/` becomes `https://host/`). Nothing else is
 * touched: a `name@version` or `npm:name@version` in the message stays as it
 * is, and so does a `user:password@host` written without `//`.
 */
export function redactRegistryCredentialsInMessage(message: string): string {
  return message.replace(AUTHORITY_CREDENTIALS, '//');
}
