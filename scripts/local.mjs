import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, relative, isAbsolute, sep, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { postgresStore } from '../lib/store.mjs';
import { createGateway } from '../lib/gateway.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../public');
if(!process.env.DATABASE_URL||!process.env.MANAGEMENT_PASSWORD){console.error('Configure DATABASE_URL e MANAGEMENT_PASSWORD no arquivo .env.');process.exit(1);}
const store=await postgresStore(process.env.DATABASE_URL);
const gateway=createGateway(store,{managementPassword:process.env.MANAGEMENT_PASSWORD,secure:false});
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const port=Number(process.env.PORT||3000);
http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,`http://localhost:${port}`);
  if(url.pathname==='/api/gateway'){
   const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>65536){res.writeHead(413);res.end();return;}chunks.push(c);}
   const response=await gateway(new Request(`http://${req.headers.host}${req.url}`,{method:req.method,headers:req.headers,...(['GET','HEAD'].includes(req.method)?{}:{body:Buffer.concat(chunks)})}));res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
  }
  const pathname=url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname);
  const file=resolve(root,'.'+pathname);
  const rel=relative(root,file);
  if(rel==='..'||rel.startsWith('..'+sep)||isAbsolute(rel)){res.writeHead(404);res.end('Not found');return;}
  const content=await readFile(file);res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','X-Content-Type-Options':'nosniff'});res.end(content);
 }catch{res.writeHead(404);res.end('Not found');}
}).listen(port,'127.0.0.1',()=>console.log(`INSUMOS LAB LOCAL: http://localhost:${port}`));
