import test from 'node:test';
import assert from 'node:assert/strict';
import { schemaStatements } from '../lib/schema.mjs';
import { HttpError, text, enumValue } from '../lib/validation.mjs';

test('schema creates the request and audit tables idempotently',()=>{
  const sql=schemaStatements.join('\n');
  for(const table of ['technicians','sessions','supplies','supply_requests','request_items','request_history']) assert.match(sql,new RegExp(`CREATE TABLE IF NOT EXISTS ${table}`));
});
test('text validator trims and rejects empty input',()=>{
  assert.equal(text('  insumo  ','Nome'), 'insumo');
  assert.throws(()=>text('   ','Nome'),e=>e instanceof HttpError&&e.status===400);
});
test('enum validator rejects unknown values',()=>{
  assert.equal(enumValue('MORNING',['MORNING','NIGHT'],'Turno'),'MORNING');
  assert.throws(()=>enumValue('INVALID',['MORNING'],'Turno'),e=>e instanceof HttpError&&e.status===400);
});
