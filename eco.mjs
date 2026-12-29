#!/usr/bin/env node
import {parseArgs} from 'node:util'
import {read,verify,restore,createRun,ensure,write,hash} from './lib/io.mjs'
import path from 'node:path'
import {doctor} from './lib/client.mjs'
import {execute} from './lib/run.mjs'
import {bench,infer,batchPrompt} from './lib/model.mjs'
import {fetchBadge} from './lib/sample.mjs'
import {compareSpec} from './lib/spec.mjs'
import {matrix,gradeText,parseResponse} from './lib/matrix.mjs'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {replay} from './lib/replay.mjs'
import {audit} from './lib/audit.mjs'
const {values:v,positionals:[cmd]}=parseArgs({allowPositionals:true,options:{
 ...Object.fromEntries('project intent out run approve dest text driver fixture spec provider response'.split(' ').map(k=>[k,{type:'string'}])),
 gui:{type:'boolean'},help:{type:'boolean'},supplement:{type:'boolean'}
}})
try{
 if(cmd==='doctor')console.log(doctor())
 else if(cmd==='audit')console.log(JSON.stringify(audit(),null,2))
 else if(cmd==='prompt')console.log(batchPrompt())
 else if(cmd==='import'){
   ensure(v.provider?.trim()&&v.response,'需要 --provider 和 --response')
   const raw=fs.readFileSync(v.response,'utf8')
   const dir=createRun(v.out,'import')
   console.log('RUN',dir)
   write(path.join(dir,'answer.txt'),raw)
   const {score,output}=parseResponse(raw)
   write(path.join(dir,'score.json'),{provider:v.provider,promptHash:hash(batchPrompt()),inputHash:hash(output),time:new Date().toISOString(),...score})
   ensure(score.tests.every(Boolean),'SUITE_FAILED')
   const dest=path.join(dir,'case1.json')
   write(dest,output.case1)
   console.log('PREVIEW INPUT',dest)
 }
 else if(cmd==='matrix')console.table(matrix(v.supplement))
 else if(cmd==='grade'){
   const result=gradeText(fs.readFileSync(v.response,'utf8'))
   console.log(JSON.stringify(result))
   if(!result.strict)process.exitCode=2
 }
 else if(cmd==='replay')replay(v.project||await fetchBadge(v.dest),v.out,v.provider,v.supplement)
 else if(cmd==='compare'){
   const r=compareSpec(read(v.spec))
   console.log(JSON.stringify(r,null,2))
   if(r.status==='BLOCKED')process.exitCode=2
 }
 else if(cmd==='fetch')console.log(await fetchBadge(v.dest))
 else if(cmd==='verify')console.log('OK files',verify(v.run))
 else if(cmd==='restore')console.log('RESTORED SHA256',restore(v.run,v.dest))
 else if(cmd==='bench')await bench(v.out,v.driver)
 else if(cmd==='propose'){
   ensure(v.text,'需要 --text')
   const dir=createRun(v.out,'proposal')
   console.log(dir,(await infer(v.text,dir,v.driver)).intent)
 }else if(['preview','apply','inventory','demo'].includes(cmd)){
   const sense=['mcu','connector'].includes(v.fixture)
   const file=v.project||(cmd==='demo'?(sense?fileURLToPath(new URL('../Sense8/Sense8 Rev B.eprj3',import.meta.url)):await fetchBadge(v.dest)):null)
   ensure(file,'需要 --project 指定工程文件')
   const {report:r}=execute({file,mode:cmd,gui:v.gui,root:v.out,oldDir:v.run,token:v.approve,fixture:v.fixture,intent:v.intent?read(v.intent):undefined})
   if(r.status==='FAILED')process.exitCode=1
   if(r.status==='BLOCKED')process.exitCode=2
 }else{
   console.log('  prompt | import --provider NAME --response FILE')
   console.log('ECO Guard 0.2.0\n  doctor | fetch | demo [--fixture rename] | bench [--driver api]\n  propose --text "需求" | inventory --project FILE\n  preview --project FILE --intent FILE\n  apply --project FILE --run PREVIEW_DIR --approve HASH\n  verify --run DIR | restore --run DIR --dest NEW_DIR\n  可选 --gui 及 --out DIR')
   console.log('  compare --spec FILE | bench --driver batch | matrix [--supplement] | audit | grade --response FILE | replay [--provider NAME] [--supplement] | demo --project FILE --fixture mcu|connector')
   if(cmd&&!v.help)process.exitCode=1
 }
}catch(e){console.error(e.message);process.exitCode=1}
