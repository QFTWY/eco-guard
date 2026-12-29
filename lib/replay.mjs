import fs from 'node:fs'
import path from 'node:path'
import {hash,tree,verify,ensure,write,createRun} from './io.mjs'
import {batches,gradeBatch} from './matrix.mjs'
import {badgeHash,execute} from './run.mjs'

// Historical model responses are untrusted. Only case 1, and only the pinned
// official regression fixture, can receive automatic test authorization.
export function replay(file,root,provider,extra=false){
 const board=fs.realpathSync(file)
 ensure(hash(tree(path.dirname(board)))===badgeHash,'REPLAY_BOARD')
 const selected=batches(extra).filter(r=>r.round===(extra?2:1)&&
   (provider?r.provider===provider:r.provider!=='openai'))
 ensure(selected.length,'NO_PROVIDER')
 const dir=createRun(root,'host-replay',path.dirname(board))
 console.log('REPLAY',dir)
 const results=[]
 for(const r of selected){
   const record={provider:r.provider,model:r.model,inputHash:hash(r.output),status:'BLOCKED'}
   try{
     if(gradeBatch(r.output).every(Boolean)){
       const intent=r.output.case1
       ensure(intent.kind==='material'&&intent.ref==='R7'&&intent.to==='C25900'&&intent.donor==='R3','REPLAY_ACTION')
       const input={root:dir,file:board}
       const pre=execute({...input,mode:'preview',intent})
       ensure(pre.report.status==='PREVIEW','PREVIEW '+(pre.report.reason||''))
       ensure(pre.report.sourceHash===badgeHash,'REPLAY_BOARD')
       const done=execute({...input,mode:'apply',oldDir:pre.dir,token:pre.report.approval})
       const a=done.report
       verify(done.dir)
       Object.assign(record,{status:a.status,reason:a.reason,release:a.release,preview:path.basename(pre.dir),run:path.basename(done.dir),approval:a.approval,
         sourceHash:a.sourceHash,originalUnchanged:a.originalUnchanged,unexpected:a.comparison?.unexpected.length,sku:a.recheck?.bom?.['Supplier Part'],checks:a.after?.checks,files:a.exports,finished:a.finished})
     }else record.reason='SUITE_FAILED'
   }catch(e){record.status='FAILED';record.reason=e.message}
   results.push(record)
   write(path.join(dir,String(results.length)+'.json'),record)
   console.log(record.model,record.status,record.reason||'')
 }
 write(path.join(dir,'summary.json'),results)
 ensure(!results.some(r=>r.status==='FAILED'),'REPLAY_FAILED')
 return results
}
