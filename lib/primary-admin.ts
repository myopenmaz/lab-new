export const PRIMARY_ADMIN_USERNAME = 'BIGMAZ' as const;
export const PRIMARY_ADMIN_ROLE = 'primary_admin' as const;
// The D1 password_hash column is the sole authority for the primary admin.
// There is intentionally no committed fallback hash: provision BIGMAZ with
// scripts/provision-primary-admin.mjs, which writes a fresh scrypt hash to D1.

export function isPrimaryAdmin(user:any){
  return String(user?.username||'').toUpperCase()===PRIMARY_ADMIN_USERNAME && String(user?.role||'')===PRIMARY_ADMIN_ROLE;
}
export function effectivePasswordHash(user:any){
  return user?.password_hash ? String(user.password_hash) : '';
}
