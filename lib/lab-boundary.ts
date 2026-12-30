/** Fail-closed environment boundary for CBC Lab (Cloudflare Workers + D1 + R2). */
export function assertLabEnvironment(env: Record<string, unknown> = process.env as Record<string, unknown>): string {
  if (String(env?.CBC_ENV || '') !== 'lab') throw new Error('CBC Lab disabled: CBC_ENV must be lab');
  return 'lab';
}
