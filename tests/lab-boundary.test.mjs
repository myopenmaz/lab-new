import test from 'node:test';
import assert from 'node:assert/strict';
import {assertLabSupabaseUrl} from '../lib/lab-boundary.ts';
test('Lab boundary rejects production Supabase and invalid environments',()=>{
  const old=process.env.CBC_ENV; process.env.CBC_ENV='lab';
  try{
    assert.throws(()=>assertLabSupabaseUrl('https://ansdwoahdpttgzoovlbr.supabase.co','abcdefghijklmnopqrst'));
    assert.throws(()=>assertLabSupabaseUrl('https://evil.example','abcdefghijklmnopqrst'));
    assert.throws(()=>assertLabSupabaseUrl('https://abcdefghijklmnopqrst.supabase.co','abcdefghijklmnopqrst'));
    assert.equal(assertLabSupabaseUrl('https://cmdqjkgsiyjyrijxhiiw.supabase.co','cmdqjkgsiyjyrijxhiiw'),'https://cmdqjkgsiyjyrijxhiiw.supabase.co');
    process.env.CBC_ENV='production';
    assert.throws(()=>assertLabSupabaseUrl('https://abcdefghijklmnopqrst.supabase.co','abcdefghijklmnopqrst'));
  }finally{if(old===undefined)delete process.env.CBC_ENV;else process.env.CBC_ENV=old;}
});
