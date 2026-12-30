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

test('consume_security_rate_limit RPC is called via dbAdmin().rpc()', async () => {
  const limit = read('lib/security-rate-limit.ts');
  assert.ok(limit.includes("dbAdmin().rpc('consume_security_rate_limit',"), 'server route calls the RPC');
  assert.ok(limit.includes('{p_key:key,p_limit:limit,p_window_seconds:windowSeconds}'), 'RPC parameters passed');
});

test('consume_security_rate_limit RPC is implemented in lib/db.ts with D1 table', async () => {
  const db = read('lib/db.ts');
  const schema = read('d1/schema.sql');
  assert.ok(db.includes("if (name === 'consume_security_rate_limit')"), 'RPC implemented');
  assert.ok(db.includes('function rpcConsumeRateLimit'), 'rate limit implementation present');
  assert.ok(db.includes('retry_after'), 'return shape includes retry_after');
  assert.ok(schema.includes('CREATE TABLE IF NOT EXISTS security_rate_limits'), 'D1 table defined');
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
