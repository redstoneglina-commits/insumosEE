import { postgresStore } from '../lib/store.mjs';
import { createGateway } from '../lib/gateway.mjs';
let handler;
export default {
  async fetch(request){
    try{
      if(!process.env.DATABASE_URL)return new Response(JSON.stringify({error:'DATABASE_URL não configurada.'}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
      if(!process.env.MANAGEMENT_PASSWORD)return new Response(JSON.stringify({error:'MANAGEMENT_PASSWORD não configurada.'}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
      if(!handler)handler=postgresStore(process.env.DATABASE_URL).then(store=>createGateway(store,{managementPassword:process.env.MANAGEMENT_PASSWORD,secure:true})).catch(error=>{handler=null;throw error;});
      return await (await handler)(request);
    }catch(error){console.error(error);return new Response(JSON.stringify({error:'Banco de dados indisponível ou não configurado.'}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});}
  }
};
