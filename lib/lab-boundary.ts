/** Fail-closed boundary for CBC Lab Supabase access. */
const LAB_SUPABASE_REF = 'cmdqjkgsiyjyrijxhiiw';
export function assertLabSupabaseUrl(input: string, expectedRef?: string): string {
  if (process.env.CBC_ENV !== 'lab') throw new Error('CBC Lab disabled: CBC_ENV must be lab');
  const ref = String(expectedRef || process.env.CBC_LAB_SUPABASE_REF || '').trim();
  if (ref !== LAB_SUPABASE_REF) throw new Error('CBC Lab rejected an unexpected Supabase project');
  let url: URL;
  try { url = new URL(input); } catch { throw new Error('Invalid CBC Lab Supabase URL'); }
  if (url.protocol !== 'https:' || url.hostname !== `${ref}.supabase.co` || url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
    throw new Error('CBC Lab rejected non-lab Supabase endpoint');
  }
  return url.origin;
}
