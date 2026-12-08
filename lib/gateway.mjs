import { randomBytes, randomUUID, createHash, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { HttpError, fail, text, enumValue, json } from './validation.mjs';
const scrypt=promisify(scryptCb);
const hash=value=>createHash('sha256').update(value).digest('hex');
const tokenFrom=req=>req.headers.get('cookie')?.match(/(?:^|;\s*)insumos_session=([a-f0-9]{64})(?:;|$)/)?.[1];
const cookie=(value,secure,maxAge=43200)=>`insumos_session=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure?'; Secure':''}`;
async function passwordHash(password){const salt=randomBytes(16).toString('hex');return `${salt}:${(await scrypt(password,salt,64)).toString('hex')}`;}
async function verifyPassword(password,stored){const [salt,expected]=String(stored||'').split(':');if(!salt||!expected)return false;const actual=(await scrypt(password,salt,64)).toString('hex');const a=Buffer.from(actual),b=Buffer.from(expected);return a.length===b.length&&timingSafeEqual(a,b);}
const shifts=['MORNING','NIGHT'];
const statuses=['RECEIVED','IN_PROGRESS','WAITING_PURCHASE','PURCHASED','READY_FOR_PICKUP','DELIVERED','REJECTED'];
const priorities=['LOW','NORMAL','HIGH','URGENT'];
export function createGateway(store,config={}){
 const secure=config.secure!==false;
 return async function gateway(req){
  try{
   if(req.method!=='POST')fail(405,'Método não permitido.');
   const origin=req.headers.get('origin');if(req.headers.get('sec-fetch-site')==='cross-site'||(origin&&origin!==new URL(req.url).origin))fail(403,'Origem não autorizada.');
   if(!(req.headers.get('content-type')||'').includes('application/json'))fail(415,'Envie JSON.');
   const raw=await req.text();if(Buffer.byteLength(raw)>65536)fail(413,'Solicitação muito grande.');
   let b;try{b=JSON.parse(raw);}catch{fail(400,'JSON inválido.');}if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'Solicitação inválida.');
   await store.ensureSchema();
   const action=b.action, token=tokenFrom(req), tokenHash=token?hash(token):null;
   if(action==='register'||action==='login-tech'||action==='login-management'){
    const ip=(req.headers.get('x-forwarded-for')||'local').split(',')[0].trim();if(!await store.limit(`auth:${hash(ip)}`,30,900))fail(429,'Muitas tentativas. Aguarde 15 minutos.');
    let user;
    if(action==='register'){
      const name=text(b.name,'Nome',100),registration=text(b.registration,'Registro',40).toUpperCase(),shift=enumValue(b.shift,shifts,'Turno'),password=text(b.password,'Senha',128);if(password.length<8)fail(400,'A senha deve ter pelo menos 8 caracteres.');
      const created=await store.createTechnician({id:randomUUID(),name,registration,shift,passwordHash:await passwordHash(password)});if(!created)fail(409,'Este registro já está cadastrado.');
      user={role:'TECHNICIAN',name:created.name,technicianId:created.id,registration:created.registration,shift:created.shift};
    }else if(action==='login-tech'){
      const registration=text(b.registration,'Registro',40).toUpperCase(),password=text(b.password,'Senha',128),t=await store.technicianByRegistration(registration);if(!t||!t.active||!await verifyPassword(password,t.password_hash))fail(401,'Registro ou senha incorretos.');
      user={role:'TECHNICIAN',name:t.name,technicianId:t.id,registration:t.registration,shift:t.shift};
    }else{
      const password=text(b.password,'Senha',256);if(!config.managementPassword||password!==config.managementPassword)fail(401,'Senha da gestão incorreta.');user={role:'MANAGEMENT',name:'Gestão'};
    }
    const sessionToken=randomBytes(32).toString('hex');await store.createSession(hash(sessionToken),user,new Date(Date.now()+43200000).toISOString());return json({user:{role:user.role,name:user.name,registration:user.registration,shift:user.shift}},200,{'Set-Cookie':cookie(sessionToken,secure)});
   }
   if(action==='logout'){if(tokenHash)await store.endSession(tokenHash);return json({ok:true},200,{'Set-Cookie':cookie('',secure,0)});}
   const user=tokenHash?await store.session(tokenHash):null;
   if(action==='session')return json({user:user?{role:user.role,name:user.name,registration:user.registration,shift:user.shift}:null});
   if(!user)fail(401,'Faça login para continuar.');
   if(action==='dashboard'){
     const [requests,supplies,categories]=await Promise.all([store.listRequests(user),store.supplies(),store.categories()]);
     return json({requests,supplies,categories,summary:user.role==='MANAGEMENT'?await store.summary():null,technicians:user.role==='MANAGEMENT'?await store.technicians():[]});
   }
   if(action==='create-request'){
     if(!Array.isArray(b.items)||b.items.length<1||b.items.length>30)fail(400,'Adicione de 1 a 30 itens.');
     const items=b.items.map((item)=>{const quantity=Number(item.quantity);if(!Number.isFinite(quantity)||quantity<=0||quantity>100000)fail(400,'Quantidade inválida.');const unit=text(item.unit||'unidade','Unidade',30);const isCustom=!!item.isCustom;return {supplyId:isCustom?null:text(item.supplyId,'Insumo',80),itemName:text(item.itemName,'Nome do insumo',160),specification:typeof item.specification==='string'?item.specification.trim().slice(0,500):'',quantity,unit,isCustom,addToCatalog:!!item.addToCatalog};});
     const request=await store.createRequest({id:randomUUID(),protocol:`INS-${new Date().toISOString().slice(0,10).replaceAll('-','')}-${randomBytes(3).toString('hex').toUpperCase()}`,technicianId:user.technician_id,priority:enumValue(b.priority||'NORMAL',priorities,'Prioridade'),justification:text(b.justification,'Justificativa',1000),neededBy:b.neededBy||null,items,actor:user.name});return json({request},201);
   }
   if(action==='update-request'){
     if(user.role!=='MANAGEMENT')fail(403,'Somente a gestão pode atualizar solicitações.');
     const id=text(b.id,'Solicitação',80),status=enumValue(b.status,statuses,'Status'),note=typeof b.note==='string'?b.note.trim().slice(0,1000):'',estimatedDate=b.estimatedDate||null;
     const request=await store.updateRequest(id,{status,note,estimatedDate,actor:user.name});if(!request)fail(404,'Solicitação não encontrada.');return json({request});
   }
   if(action==='create-supply'){
     if(user.role!=='MANAGEMENT')fail(403,'Somente a gestão pode cadastrar insumos.');
     const supply=await store.createSupply({name:text(b.name,'Nome',160),technicalName:typeof b.technicalName==='string'?b.technicalName.trim().slice(0,160):'',description:typeof b.description==='string'?b.description.trim().slice(0,500):'',unit:text(b.unit||'unidade','Unidade',30),categoryName:typeof b.category==='string'?b.category.trim().slice(0,80):'',standard:typeof b.standard==='string'?b.standard.trim().slice(0,100):'',clause:typeof b.clause==='string'?b.clause.trim().slice(0,80):'',referenceStatus:'A VALIDAR'});return json({supply},201);
   }
   if(action==='update-supply'){if(user.role!=='MANAGEMENT')fail(403,'Somente a gestão pode editar o catálogo.');const id=text(b.id,'Insumo',80),supply=await store.updateSupply(id,{name:text(b.name,'Nome',160),technicalName:typeof b.technicalName==='string'?b.technicalName.trim().slice(0,160):'',description:typeof b.description==='string'?b.description.trim().slice(0,500):'',unit:text(b.unit||'unidade','Unidade',30),categoryName:typeof b.category==='string'?b.category.trim().slice(0,80):'',standard:typeof b.standard==='string'?b.standard.trim().slice(0,100):'',clause:typeof b.clause==='string'?b.clause.trim().slice(0,80):''});if(!supply)fail(404,'Insumo não encontrado.');return json({supply});}
   if(action==='technicians') {if(user.role!=='MANAGEMENT')fail(403,'Acesso restrito à gestão.');return json({technicians:await store.technicians()});}
   if(action==='deactivate-technician'){if(user.role!=='MANAGEMENT')fail(403,'Acesso restrito à gestão.');const id=text(b.id,'Técnico',80);const technician=await store.deactivateTechnician(id);if(!technician)fail(404,'Técnico não encontrado ou já inativo.');return json({technician});}
   if(action==='management-reset-password'){if(user.role!=='MANAGEMENT')fail(403,'Somente a gestão pode redefinir senhas.');const id=text(b.id,'Técnico',80),newPassword=text(b.newPassword,'Nova senha',128);if(newPassword.length<8)fail(400,'A senha provisória deve ter pelo menos 8 caracteres.');const technician=await store.resetTechnicianPassword(id,await passwordHash(newPassword));if(!technician)fail(404,'Técnico não encontrado ou inativo.');return json({technician});}
   if(action==='catalogize-request-item'){if(user.role!=='MANAGEMENT')fail(403,'Acesso restrito à gestão.');const itemId=text(b.itemId,'Item',80);const item=await store.catalogizeRequestItem(itemId);if(!item)fail(404,'Item não encontrado ou já processado.');return json({item});}
   fail(404,'Ação não encontrada.');
  }catch(error){if(error instanceof HttpError)return json({error:error.message},error.status);console.error(error);return json({error:'Não foi possível concluir a operação. Verifique a conexão com o banco.'},500);}
 };
}
