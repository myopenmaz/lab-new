// Shared request-security helpers for state-changing auth/admin APIs.

// Origin check for browser-issued state-changing requests. Requests without
// an Origin header (curl, server-side/test tools) are allowed; a present
// Origin must match the origin the Worker itself is served from.
export function isSameOriginRequest(req:Request){
  const origin=req.headers.get('origin');
  if(!origin) return true;
  try{
    const expected=new URL(req.url).origin;
    return new URL(origin).origin===expected;
  }catch{
    return false;
  }
}

// Trusted base URL for links sent out of band (password-reset emails).
// Derived from the request the Worker actually received, never from a
// client-supplied Host/forwarded header or request body.
export function trustedOrigin(req:Request){
  try{
    return new URL(req.url).origin;
  }catch{
    return '';
  }
}

export function normalizeUsername(value:unknown){
  return String(value||'').trim();
}

// Exact, case-normalized username lookup candidates. Stored usernames are
// lower-case (generated) or upper-case (BIGMAZ); querying these exact
// variants with IN (...) avoids LIKE/ILIKE wildcard semantics entirely
// (e.g. '_' in a username must not act as a single-character wildcard).
// Callers must still verify normalized equality in JS and fail closed on
// multiple matches.
export function usernameLookupVariants(username:string){
  const raw=normalizeUsername(username);
  return Array.from(new Set([raw,raw.toLowerCase(),raw.toUpperCase()]));
}

export function usernameMatches(stored:unknown,candidate:string){
  return String(stored||'').toLowerCase()===normalizeUsername(candidate).toLowerCase();
}

export const ADMIN_USERNAME_PATTERN=/^[A-Za-z0-9._-]{3,40}$/;
