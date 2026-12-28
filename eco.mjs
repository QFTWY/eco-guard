#!/usr/bin/env node
import {parseArgs} from 'node:util'
import {read,verify,restore,createRun,ensure} from './lib/io.mjs'
import {doctor} from './lib/client.mjs'
import {execute} from './lib/run.mjs'
import {bench,infer} from './lib/model.mjs'
import {fetchBadge} from './lib/sample.mjs'
import {compareSpec} from './lib/spec.mjs'
const {values:v,positionals:[cmd]}=parseArgs({allowPositionals:true,options:{
 ...Object.fromEntries('project intent out run approve dest text driver fixture spec'.split(' ').map(k=>[k,{type:'string'}])),
 gui:{type:'boolean'},help:{type:'boolean'}
}})
try{
 if(cmd==='doctor')console.log(doctor())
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
   const file=v.project||(cmd==='demo'?await fetchBadge(v.dest):null)
   ensure(file,'需要 --project 指定工程文件')
   const {report:r}=execute({file,mode:cmd,gui:v.gui,root:v.out,oldDir:v.run,token:v.approve,fixture:v.fixture,intent:v.intent?read(v.intent):undefined})
   if(r.status==='FAILED')process.exitCode=1
   if(r.status==='BLOCKED')process.exitCode=2
 }else{
   console.log('ECO Guard 0.1.0\n  doctor | fetch | demo [--fixture rename] | bench [--driver api]\n  propose --text "需求" | inventory --project FILE\n  preview --project FILE --intent FILE\n  apply --project FILE --run PREVIEW_DIR --approve HASH\n  verify --run DIR | restore --run DIR --dest NEW_DIR\n  可选 --gui 及 --out DIR')
   console.log('  compare --spec FILE | bench --driver batch')
   if(cmd&&!v.help)process.exitCode=1
 }
}catch(e){console.error(e.message);process.exitCode=1}
