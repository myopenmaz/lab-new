import test from 'node:test';
import assert from 'node:assert/strict';
import {clientAdminAccount} from '../lib/client-account.ts';

test('dashboard account retains the shell identity without credential fields',()=>{
 const account=clientAdminAccount({id:'synthetic',username:'team-user',display_name:null,role:'leader',password_hash:'private',token_hash:'private'});
 assert.equal((account.display_name||account.username).trim(),'team-user');
 assert.equal(account.role,'leader');
 assert.equal('password_hash' in account,false);
 assert.equal('token_hash' in account,false);
});
