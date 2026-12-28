import fs from 'node:fs'
import path from 'node:path'
import {ensure,hash,tree,write} from './io.mjs'
import {badgeHash} from './run.mjs'
export async function fetchBadge(dest='runs/badge'){
 const dir=path.resolve(dest)
 if(!fs.existsSync(dir)){
   const tmp=dir+'.partial-'+Date.now()
   fs.mkdirSync(tmp,{recursive:true})
   for(const file of ['prompt-badge-4layer.eprj3','panel/Panel1.epan2','pcb/PCB1.epcb2','sch/Schematic1/P1.esch2','sch/Schematic1/Schematic1.ecfg']){
     const url='https://raw.githubusercontent.com/easyeda/using-easyeda-cli-to-design-pcb-with-ai/84560a02a06ae3804fc7fb548f816f890463e947/board/rev3-4layer/'+file
     const response=await fetch(url,{signal:AbortSignal.timeout(60000)})
     ensure(response.ok,'GitHub 下载失败 '+file)
     fs.mkdirSync(path.dirname(path.join(tmp,file)),{recursive:true})
     write(path.join(tmp,file),Buffer.from(await response.arrayBuffer()))
   }
   ensure(hash(tree(tmp))===badgeHash,'官方样板校验失败')
   fs.renameSync(tmp,dir)
 }
 ensure(hash(tree(dir))===badgeHash,'目标目录不是未经更改的官方样板')
 return path.join(dir,'prompt-badge-4layer.eprj3')
}
