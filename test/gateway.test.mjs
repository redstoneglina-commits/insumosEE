import test from 'node:test';
import assert from 'node:assert/strict';
import { createGateway } from '../lib/gateway.mjs';

function fakeStore(){
  const technicians=new Map(),sessions=new Map();
  return {
    ensureSchema:async()=>{},limit:async()=>true,
    technicianByRegistration:async registration=>technicians.get(registration),
    createTechnician:async t=>{if(technicians.has(t.registration))return null;technicians.set(t.registration,{...t,active:true});return {id:t.id,name:t.name,registration:t.registration,shift:t.shift};},
    createSession:async(hash,user)=>sessions.set(hash,{role:user.role,name:user.name,technician_id:user.technicianId,registration:user.registration,shift:user.shift}),
    session:async hash=>sessions.get(hash)||null,endSession:async hash=>sessions.delete(hash),
    listRequests:async()=>[],supplies:async()=>[],categories:async()=>[],summary:async()=>({total:0,pending:0,byStatus:{}}),technicians:async()=>[],
    deactivateTechnician:async id=>({id,name:'Ana',registration:'LAB-001'}),resetTechnicianPassword:async(id,passwordHash)=>({id,passwordHash}),updateSupply:async(id,supply)=>({id,...supply}),catalogizeRequestItem:async itemId=>({id:itemId,item_name:'Carne de churrasco'})
  };
}
const post=(action,data={})=>new Request('http://localhost/api/gateway',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,...data})});

test('technician can register and receive a session cookie',async()=>{
  const handler=createGateway(fakeStore(),{managementPassword:'gestao-segura',secure:false});
  const response=await handler(post('register',{name:'Ana Técnica',registration:'LAB-001',shift:'MORNING',password:'senha-forte-123'}));
  assert.equal(response.status,200);
  assert.match(response.headers.get('set-cookie'),/HttpOnly/);
  assert.equal((await response.json()).user.name,'Ana Técnica');
});
test('management password opens a management session',async()=>{
  const handler=createGateway(fakeStore(),{managementPassword:'gestao-segura',secure:false});
  const bad=await handler(post('login-management',{password:'errada'}));
  assert.equal(bad.status,401);
  const good=await handler(post('login-management',{password:'gestao-segura'}));
  assert.equal(good.status,200);
  assert.equal((await good.json()).user.role,'MANAGEMENT');
});


test('only management can remove technician access and catalogize a requested item',async()=>{
  const handler=createGateway(fakeStore(),{managementPassword:'gestao-segura',secure:false});
  const techLogin=await handler(post('register',{name:'Ana Técnica',registration:'LAB-002',shift:'NIGHT',password:'senha-forte-123'}));
  const techCookie=techLogin.headers.get('set-cookie').split(';')[0];
  const denied=await handler(new Request('http://localhost/api/gateway',{method:'POST',headers:{'content-type':'application/json',cookie:techCookie},body:JSON.stringify({action:'deactivate-technician',id:'t1'})}));
  assert.equal(denied.status,403);
  const managerLogin=await handler(post('login-management',{password:'gestao-segura'}));
  const managerCookie=managerLogin.headers.get('set-cookie').split(';')[0];
  const removed=await handler(new Request('http://localhost/api/gateway',{method:'POST',headers:{'content-type':'application/json',cookie:managerCookie},body:JSON.stringify({action:'deactivate-technician',id:'t1'})}));
  assert.equal(removed.status,200);
  const catalogued=await handler(new Request('http://localhost/api/gateway',{method:'POST',headers:{'content-type':'application/json',cookie:managerCookie},body:JSON.stringify({action:'catalogize-request-item',itemId:'item-1'})}));
  assert.equal(catalogued.status,200);
});


test('management can reset technician password and edit catalog supplies; technicians cannot',async()=>{
  const handler=createGateway(fakeStore(),{managementPassword:'gestao-segura',secure:false});
  const techLogin=await handler(post('register',{name:'Bruna Técnica',registration:'LAB-003',shift:'MORNING',password:'senha-forte-123'}));
  const techCookie=techLogin.headers.get('set-cookie').split(';')[0];
  const deniedReset=await handler(new Request('http://localhost/api/gateway',{method:'POST',headers:{'content-type':'application/json',cookie:techCookie},body:JSON.stringify({action:'management-reset-password',id:'t1',newPassword:'nova-senha-123'})}));
  assert.equal(deniedReset.status,403);
  const deniedEdit=await handler(new Request('http://localhost/api/gateway',{method:'POST',headers:{'content-type':'application/json',cookie:techCookie},body:JSON.stringify({action:'update-supply',id:'s1',name:'Água destilada',unit:'L'})}));
  assert.equal(deniedEdit.status,403);
  const managerLogin=await handler(post('login-management',{password:'gestao-segura'}));
  const managerCookie=managerLogin.headers.get('set-cookie').split(';')[0];
  const reset=await handler(new Request('http://localhost/api/gateway',{method:'POST',headers:{'content-type':'application/json',cookie:managerCookie},body:JSON.stringify({action:'management-reset-password',id:'t1',newPassword:'senha-provisoria-123'})}));
  assert.equal(reset.status,200);
  const edit=await handler(new Request('http://localhost/api/gateway',{method:'POST',headers:{'content-type':'application/json',cookie:managerCookie},body:JSON.stringify({action:'update-supply',id:'s1',name:'Água destilada',unit:'L'})}));
  assert.equal(edit.status,200);
  const removedSelfService=await handler(new Request('http://localhost/api/gateway',{method:'POST',headers:{'content-type':'application/json',cookie:techCookie},body:JSON.stringify({action:'change-password',currentPassword:'senha-forte-123',newPassword:'nova-senha-123'})}));
  assert.equal(removedSelfService.status,404);
});
