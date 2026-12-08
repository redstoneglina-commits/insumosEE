import { randomUUID } from 'node:crypto';
import { schemaStatements } from './schema.mjs';

export async function postgresStore(url){
  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(url);
  const q = (query,params=[]) => sql.query(query,params);
  let ready;
  async function ensureSchema(){
    if(!ready) ready=(async()=>{for(const statement of schemaStatements) await q(statement);})();
    try{await ready;}catch(error){ready=null;throw error;}
  }
  async function requestRows(where,params=[]){
    const rows=await q(`SELECT r.*, t.name AS technician_name, t.registration, t.shift FROM supply_requests r JOIN technicians t ON t.id=r.technician_id ${where} ORDER BY r.created_at DESC LIMIT 300`,params);
    if(!rows.length)return [];
    const ids=rows.map(r=>r.id);
    const [items,history]=await Promise.all([
      q('SELECT id,request_id,supply_id,item_name,specification,quantity,unit,is_custom,add_to_catalog FROM request_items WHERE request_id=ANY($1::text[]) ORDER BY item_name',[ids]),
      q('SELECT id,request_id,status,note,actor,created_at FROM request_history WHERE request_id=ANY($1::text[]) ORDER BY created_at',[ids])
    ]);
    const itemMap=new Map(),historyMap=new Map();
    for(const item of items){const list=itemMap.get(item.request_id)||[];list.push(item);itemMap.set(item.request_id,list);}
    for(const entry of history){const list=historyMap.get(entry.request_id)||[];list.push(entry);historyMap.set(entry.request_id,list);}
    return rows.map(r=>({...r,items:itemMap.get(r.id)||[],history:historyMap.get(r.id)||[]}));
  }
  return {
    ensureSchema,
    async limit(key,max,seconds){await q('DELETE FROM rate_limits WHERE expires_at < now()');const rows=await q(`INSERT INTO rate_limits(bucket,count,expires_at) VALUES($1,1,now()+($2||' seconds')::interval) ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN rate_limits.expires_at<now() THEN 1 ELSE rate_limits.count+1 END, expires_at=CASE WHEN rate_limits.expires_at<now() THEN now()+($2||' seconds')::interval ELSE rate_limits.expires_at END RETURNING count`,[key,seconds]);return Number(rows[0]?.count||0)<=max;},
    async technicianByRegistration(registration){return (await q('SELECT * FROM technicians WHERE registration=$1',[registration]))[0];},
    async updateTechnicianPassword(id,passwordHash){const rows=await q('UPDATE technicians SET password_hash=$2 WHERE id=$1 AND active=true RETURNING id',[id,passwordHash]);return rows[0]||null;},
    async createTechnician(t){return (await q('INSERT INTO technicians(id,name,registration,shift,password_hash) VALUES($1,$2,$3,$4,$5) ON CONFLICT(registration) DO NOTHING RETURNING id,name,registration,shift,active,created_at',[t.id,t.name,t.registration,t.shift,t.passwordHash]))[0];},
    async createSession(tokenHash,user,expiresAt){await q('DELETE FROM sessions WHERE expires_at<now()');await q('INSERT INTO sessions(token_hash,technician_id,role,display_name,expires_at) VALUES($1,$2,$3,$4,$5)',[tokenHash,user.technicianId||null,user.role,user.name,expiresAt]);},
    async session(tokenHash){return (await q('SELECT s.role,s.display_name AS name,s.technician_id,t.registration,t.shift FROM sessions s LEFT JOIN technicians t ON t.id=s.technician_id WHERE s.token_hash=$1 AND s.expires_at>now() AND (s.role<>\'TECHNICIAN\' OR t.active=true)',[tokenHash]))[0]||null;},
    async endSession(tokenHash){await q('DELETE FROM sessions WHERE token_hash=$1',[tokenHash]);},
    async categories(){return q('SELECT c.id,c.name,COUNT(s.id)::int AS supply_count FROM supply_categories c LEFT JOIN supplies s ON s.category_id=c.id AND s.active=true GROUP BY c.id ORDER BY c.name');},
    async supplies(){return q('SELECT s.id,s.name,s.technical_name,s.description,s.unit,s.category_id,c.name AS category,s.standard,s.clause,s.reference_status FROM supplies s LEFT JOIN supply_categories c ON c.id=s.category_id WHERE s.active=true ORDER BY c.name NULLS LAST,s.name');},
    async createSupply(s){const categoryId=s.categoryName?(await q('INSERT INTO supply_categories(id,name) VALUES($1,$2) ON CONFLICT(name) DO UPDATE SET name=EXCLUDED.name RETURNING id',[randomUUID(),s.categoryName]))[0].id:null;return (await q('INSERT INTO supplies(id,name,technical_name,description,unit,category_id,standard,clause,reference_status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id,name,unit,category_id',[randomUUID(),s.name,s.technicalName||null,s.description||null,s.unit,categoryId,s.standard||null,s.clause||null,s.referenceStatus||'A VALIDAR']))[0];},
    async updateSupply(id,s){const categoryId=s.categoryName?(await q('INSERT INTO supply_categories(id,name) VALUES($1,$2) ON CONFLICT(name) DO UPDATE SET name=EXCLUDED.name RETURNING id',[randomUUID(),s.categoryName]))[0].id:null;const rows=await q('UPDATE supplies SET name=$2,technical_name=$3,description=$4,unit=$5,category_id=$6,standard=$7,clause=$8,updated_at=now() WHERE id=$1 AND active=true RETURNING id,name,unit,category_id',[id,s.name,s.technicalName||null,s.description||null,s.unit,categoryId,s.standard||null,s.clause||null]);return rows[0]||null;},
    async createRequest(r){
      const items=r.items.map(item=>({id:randomUUID(),supply_id:item.supplyId||null,item_name:item.itemName,specification:item.specification||null,quantity:item.quantity,unit:item.unit,is_custom:!!item.isCustom,add_to_catalog:!!item.addToCatalog}));
      await q(`WITH req AS (
        INSERT INTO supply_requests(id,protocol,technician_id,status,priority,justification,needed_by)
        VALUES($1,$2,$3,'RECEIVED',$4,$5,$6) RETURNING id
      ), ins AS (
        INSERT INTO request_items(id,request_id,supply_id,item_name,specification,quantity,unit,is_custom,add_to_catalog)
        SELECT x.id,req.id,x.supply_id,x.item_name,x.specification,x.quantity,x.unit,x.is_custom,x.add_to_catalog
        FROM req CROSS JOIN jsonb_to_recordset($8::jsonb) AS x(id text,supply_id text,item_name text,specification text,quantity numeric,unit text,is_custom boolean,add_to_catalog boolean)
        RETURNING id
      )
      INSERT INTO request_history(id,request_id,status,note,actor)
      SELECT $7,req.id,'RECEIVED','Solicitação registrada pelo técnico.',$9 FROM req`,[r.id,r.protocol,r.technicianId,r.priority,r.justification,r.neededBy||null,randomUUID(),JSON.stringify(items),r.actor]);
      return (await requestRows('WHERE r.id=$1',[r.id]))[0];
    },
    async listRequests(user){return user.role==='MANAGEMENT'?requestRows(''):requestRows('WHERE r.technician_id=$1',[user.technician_id||user.technicianId]);},
    async updateRequest(id,u){
      const changed=await q(`WITH upd AS (
        UPDATE supply_requests SET status=$2,management_note=$3,estimated_date=$4,updated_at=now() WHERE id=$1 RETURNING id
      ) INSERT INTO request_history(id,request_id,status,note,actor)
        SELECT $5,upd.id,$2,$3,$6 FROM upd RETURNING request_id`,[id,u.status,u.note||null,u.estimatedDate||null,randomUUID(),u.actor]);
      if(!changed.length)return null;
      return (await requestRows('WHERE r.id=$1',[id]))[0];
    },
    async summary(){const rows=await q('SELECT status,COUNT(*)::int AS count FROM supply_requests GROUP BY status');const total=rows.reduce((n,r)=>n+Number(r.count),0);return {total,byStatus:Object.fromEntries(rows.map(r=>[r.status,Number(r.count)])),pending:total-Number(rows.find(r=>r.status==='DELIVERED')?.count||0)-Number(rows.find(r=>r.status==='REJECTED')?.count||0)};},
    async technicians(){return q('SELECT id,name,registration,shift,active,created_at FROM technicians ORDER BY name');},
    async deactivateTechnician(id){const rows=await q('UPDATE technicians SET active=false WHERE id=$1 AND active=true RETURNING id,name,registration',[id]);if(rows.length)await q('DELETE FROM sessions WHERE technician_id=$1',[id]);return rows[0]||null;},
    async resetTechnicianPassword(id,passwordHash){const rows=await q('UPDATE technicians SET password_hash=$2 WHERE id=$1 AND active=true RETURNING id,name,registration',[id,passwordHash]);if(rows.length)await q('DELETE FROM sessions WHERE technician_id=$1',[id]);return rows[0]||null;},
    async catalogizeRequestItem(itemId){const rows=await q(`WITH src AS (SELECT ri.*,r.id AS rid FROM request_items ri JOIN supply_requests r ON r.id=ri.request_id WHERE ri.id=$1 AND ri.add_to_catalog=true), cat AS (INSERT INTO supplies(id,name,unit,reference_status) SELECT gen_random_uuid()::text,src.item_name,src.unit,'A VALIDAR' FROM src WHERE NOT EXISTS (SELECT 1 FROM supplies s WHERE lower(s.name)=lower(src.item_name) AND s.active=true) RETURNING id), chosen AS (SELECT id FROM cat UNION ALL SELECT s.id FROM supplies s JOIN src ON lower(s.name)=lower(src.item_name) WHERE s.active=true LIMIT 1) UPDATE request_items ri SET supply_id=(SELECT id FROM chosen LIMIT 1),is_custom=false,add_to_catalog=false FROM src WHERE ri.id=src.id RETURNING ri.id,ri.item_name`,[itemId]);return rows[0]||null;}
  };
}
