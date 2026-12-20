/**
 * The shortest password Caley accepts, in one place: `auth.ts` passes it to
 * better-auth as `minPasswordLength`, and the sign-up and reset pages can
 * import it for their hints and `minLength` (this module has no server
 * imports, so a client component can use it). 8 is also better-auth's default.
 */
export const MIN_PASSWORD_LENGTH = 8;
