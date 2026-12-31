import crypto from 'node:crypto';

// dbAdmin is imported lazily inside the persistence helpers below so the
// pure helpers in this module stay importable by plain Node unit tests.

// Student password-reset tokens: only the SHA-256 hash of a 32-byte random
// token is stored, tokens live 30 minutes and are single-use. The plaintext
// token only ever leaves the server in the emailed link; it is never logged
// and never returned in an API response.

export const PASSWORD_RESET_TTL_MS=30*60*1000;
export const PASSWORD_RESET_TOKEN_BYTES=32;

export function generatePasswordResetToken(){
  return crypto.randomBytes(PASSWORD_RESET_TOKEN_BYTES).toString('base64url');
}

export function hashPasswordResetToken(token:string){
  return crypto.createHash('sha256').update(String(token||'')).digest('hex');
}

export function isValidPasswordResetTokenFormat(token:unknown){
  return typeof token==='string'&&/^[A-Za-z0-9_-]{43}$/.test(token);
}

export function normalizeResetEmail(value:unknown){
  return String(value||'').trim().toLowerCase();
}

export const STUDENT_EMAIL_PATTERN=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function passwordResetExpiry(now:Date=new Date()){
  return new Date(now.getTime()+PASSWORD_RESET_TTL_MS);
}

export function isPasswordResetTokenUsable(row:any,now:Date=new Date()){
  if(!row) return false;
  if(row.used_at) return false;
  const expires=Date.parse(String(row.expires_at||''));
  return Number.isFinite(expires)&&expires>now.getTime();
}

// --- persistence (dbAdmin query builder; UPDATE ... WHERE used_at IS NULL
// --- AND expires_at > now is a single atomic statement in D1) ---

async function sb(){
  const {dbAdmin}=await import('./db');
  return dbAdmin();
}

export async function createPasswordResetToken(studentId:string,requestedIp:string){
  const token=generatePasswordResetToken();
  const now=new Date();
  const {error}=await (await sb()).from('password_reset_tokens').insert({
    student_id:studentId,
    token_hash:hashPasswordResetToken(token),
    expires_at:passwordResetExpiry(now).toISOString(),
    used_at:null,
    requested_ip:String(requestedIp||'unknown').slice(0,64)
  });
  if(error) throw error;
  return token;
}

export async function consumePasswordResetToken(token:string){
  const nowIso=new Date().toISOString();
  const {data,error}=await (await sb()).from('password_reset_tokens')
    .update({used_at:nowIso})
    .eq('token_hash',hashPasswordResetToken(token))
    .is('used_at',null)
    .gt('expires_at',nowIso)
    .select('id,student_id,expires_at,used_at')
    .maybeSingle();
  if(error) throw error;
  // The UPDATE only matched an unused, unexpired row, so a returned row is
  // the single successful consumption of that token.
  return data||null;
}

export async function invalidatePasswordResetTokenByHash(tokenHash:string){
  await (await sb()).from('password_reset_tokens').delete().eq('token_hash',tokenHash);
}

export async function deletePasswordResetTokensForStudent(studentId:string){
  await (await sb()).from('password_reset_tokens').delete().eq('student_id',studentId);
}

export async function revokeStudentSessions(studentId:string){
  await (await sb()).from('student_sessions').delete().eq('student_id',studentId);
}
