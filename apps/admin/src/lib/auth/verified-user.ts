/**
 * Identity taken from a verified access-token.
 * `getClaims()` checks the signature locally (and refreshes the cookie when
 * the token is near expiry). `getUser()` stays for bearer API tokens, which
 * have no cookie session to refresh.
 */
export type VerifiedUser = {
  id: string;
  email: string | null;
};

export function userFromClaims(
  claims: { sub?: string; email?: unknown } | null | undefined,
): VerifiedUser | null {
  if (!claims || typeof claims.sub !== 'string' || claims.sub.length === 0) return null;
  return {
    id: claims.sub,
    email: typeof claims.email === 'string' ? claims.email : null,
  };
}

type ClaimsClient = {
  auth: {
    getClaims: () => Promise<{
      data: { claims: { sub?: string; email?: unknown } } | null;
      error: { message: string } | null;
    }>;
  };
};

export async function readVerifiedUser(supabase: ClaimsClient): Promise<VerifiedUser | null> {
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) return null;
  return userFromClaims(data.claims);
}
