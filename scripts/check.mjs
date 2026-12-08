import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
for(const folder of ['lib','api','public','scripts','test']){
  for(const f of await readdir(folder)){
    if(!/\.(m?js)$/.test(f))continue;
    const result=spawnSync(process.execPath,['--check',join(folder,f)],{stdio:'inherit'});
    if(result.status!==0)process.exit(1);
  }
}
console.log('Sintaxe JavaScript validada.');
