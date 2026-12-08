// Keep auth cookies persistent across browser restarts. Supabase refreshes the
// session during protected requests, which rolls this expiry forward while the
// account remains in use. Explicit sign-out still clears the cookies immediately.
export const AUTH_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;
