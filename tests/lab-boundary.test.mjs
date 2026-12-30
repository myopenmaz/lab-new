import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../lib/lab-boundary.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, esModuleInterop: true}}).outputText;
const exports = {};
vm.runInNewContext(compiled, {exports, module: {exports}, process});

test('Lab boundary requires CBC_ENV=lab and fails closed otherwise', () => {
  const old = process.env.CBC_ENV;
  try {
    process.env.CBC_ENV = 'lab';
    assert.equal(exports.assertLabEnvironment(), 'lab');
    assert.equal(exports.assertLabEnvironment({CBC_ENV: 'lab'}), 'lab');
    assert.throws(() => exports.assertLabEnvironment({CBC_ENV: 'production'}));
    assert.throws(() => exports.assertLabEnvironment({}));
    process.env.CBC_ENV = 'production';
    assert.throws(() => exports.assertLabEnvironment());
  } finally {
    if (old === undefined) delete process.env.CBC_ENV;
    else process.env.CBC_ENV = old;
  }
});
