import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

function read(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

test('consumeRateLimit function signature includes failClosed parameter', async () => {
  const limit = read('lib/security-rate-limit.ts');
  assert.ok(
    limit.includes('export async function consumeRateLimit(scope:string,parts:string[],limit:number,windowSeconds:number,failClosed=false)'),
    'signature: (scope, parts, limit, windowSeconds, failClosed = false)'
  );
});

test('default failClosed=false means fail-open on RPC error', async () => {
  const limit = read('lib/security-rate-limit.ts');
  assert.ok(limit.includes('failClosed=false'), 'default parameter is failClosed=false');
  assert.ok(limit.includes('allowed:!failClosed'), 'error path allows requests (fail-open)');
  assert.ok(limit.includes('unavailable:failClosed'), 'unavailable mirrors failClosed');
  assert.ok(limit.includes('remaining:failClosed?0:limit'), 'remaining is 0 only when fail-closed');
});

test('consume_security_rate_limit RPC is called via supabaseAdmin().rpc()', async () => {
  const limit = read('lib/security-rate-limit.ts');
  assert.ok(limit.includes("supabaseAdmin().rpc('consume_security_rate_limit',"), 'server route calls the RPC');
  assert.ok(limit.includes('{p_key:key,p_limit:limit,p_window_seconds:windowSeconds}'), 'RPC parameters passed');
});

test('consume_security_rate_limit RPC function is defined in migrations', async () => {
  const sql = read('supabase/migrations/20260925141802_legacy_base_compatibility.sql');
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.consume_security_rate_limit'), 'function created');
  assert.ok(sql.includes('RETURNS TABLE(allowed boolean,remaining integer,retry_after integer)'), 'return shape declared');
  assert.ok(sql.includes('REVOKE ALL ON FUNCTION public.consume_security_rate_limit'), 'public execute revoked');
  assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.consume_security_rate_limit(text,integer,integer) TO service_role'), 'service_role can execute');
});

test('consumeRateLimit returns {allowed, remaining, retryAfter, unavailable} shape', async () => {
  const limit = read('lib/security-rate-limit.ts');
  assert.ok(
    limit.includes('return {allowed:row?.allowed!==false,remaining:Number(row?.remaining??limit),retryAfter:Number(row?.retry_after??windowSeconds),unavailable:false}'),
    'happy path returns the four-field shape'
  );
  assert.ok(
    limit.includes('return {allowed:!failClosed,remaining:failClosed?0:limit,retryAfter:0,unavailable:failClosed}'),
    'error path returns the four-field shape'
  );
});
