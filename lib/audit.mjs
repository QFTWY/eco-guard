import path from 'node:path'
import {ensure,hash,home,read} from './io.mjs'
import {batches,gradeBatch} from './matrix.mjs'
import {badgeHash} from './run.mjs'

export function records(){
 return ['host-replay','additional-replay'].flatMap(k=>read(path.join(home,'evidence',k+'.json')))
}

// Offline consistency check. It cannot authenticate the model service or replace live EDA runs.
export function audit(entries=records()){
 const attempts=batches(true)
 const first=new Set(),passed=new Set(),seen=new Set(),runs=new Set()
 let correct=0
 ensure(entries.length===attempts.length,'EVIDENCE_COUNT')
 for(const a of attempts){
   const key=hash(a.output)
   const matches=entries.filter(e=>e.provider===a.provider&&e.model===a.model&&e.inputHash===key)
   ensure(matches.length===1,'RESPONSE_LINK')
   const [e]=matches
   const tests=gradeBatch(a.output)
   correct+=tests.filter(Boolean).length
   const retry=seen.has(a.provider)
   seen.add(a.provider)
   if(!tests.every(Boolean)){
     ensure(e.status==='BLOCKED'&&e.reason==='SUITE_FAILED'&&!e.run&&!e.preview,'BATCH_NOT_BLOCKED')
     continue
   }
   ensure(e.status==='VERIFIED'&&e.release==='HOLD'&&e.sourceHash===badgeHash&&
     e.sku===a.output.case1.to&&e.unexpected===0&&e.originalUnchanged===true,'ENGINEERING_RESULT')
   ensure(e.files?.errors?.length===0&&e.files.bomRows===295&&e.files.placementRows===295&&
     e.files.layers===12&&e.checks?.sch?.passed===false&&e.checks?.pcb?.passed===false,'EXPORT_CHECKS')
   ensure(e.run&&e.preview&&!runs.has(e.run)&&!runs.has(e.preview)&&e.preview!==e.run,'DUPLICATE_RUN')
   runs.add(e.run)
   runs.add(e.preview)
   if(!retry)first.add(a.provider)
   passed.add(a.provider)
 }
 return {providers:seen.size,firstPass:first.size,everPassed:passed.size,batches:attempts.length,
   correct,total:attempts.length*5,verified:runs.size/2,blocked:attempts.length-runs.size/2}
}
