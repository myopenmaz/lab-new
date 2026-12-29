export const PRIMARY_ADMIN_USERNAME = 'BIGMAZ' as const;
export const PRIMARY_ADMIN_ROLE = 'primary_admin' as const;
// One-time fallback only. Once BIGMAZ changes the password, Supabase password_hash takes precedence.
export const PRIMARY_ADMIN_INITIAL_PASSWORD_HASH = 'scrypt$97c213250210ed603f4fb267ddf941e8$93b5833b8b8b35151714ad5826f90531685e8fc9ff9f12c9654aeb2d9f8f78a3abf56123d5e9ea45a36507a304ae6bd187f23221e960f427ec1f28c6eee4625f';

export function isPrimaryAdmin(user:any){
  return String(user?.username||'').toUpperCase()===PRIMARY_ADMIN_USERNAME && String(user?.role||'')===PRIMARY_ADMIN_ROLE;
}
export function effectivePasswordHash(user:any){
  if(user?.password_hash) return String(user.password_hash);
  return isPrimaryAdmin(user) ? PRIMARY_ADMIN_INITIAL_PASSWORD_HASH : '';
}
