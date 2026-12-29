import path from 'node:path'
import fs from 'node:fs'
import {read,write,ensure,hash,createRun,tree,copyTree,event,seal,verify,home} from './io.mjs'
import {capabilities,session} from './client.mjs'
import {plan,validate,summary} from './policy.mjs'
import {approval,checkApproval,review,baseline} from './verify.mjs'
import {saveExports,checkExports} from './exports.mjs'
import {html} from './report.mjs'
import {senseHash,swapPlan,swapReview} from './sense.mjs'

export const badgeHash='d78a4e14176268559a667f3d31238afb2cfafb21812d44aa4855fd207fa7f3f5'
const example=k=>read(path.join(home,'examples',k+'.json'))
function capture(dir,s){
 fs.mkdirSync(dir)
 write(path.join(dir,'snapshot.json'),s)
 for(const side of ['sch','pcb'])write(path.join(dir,side+'-netlist.json'),s.netlists[side])
 write(path.join(dir,'checks.json'),s.checks)
}
export function execute({file,intent,root,mode='preview',oldDir,token,gui=false,fixture='material'}){
 const input=fs.realpathSync(file),src=path.dirname(input),project=path.basename(input)
 ensure(/\.eprj3$/i.test(input)&&fs.statSync(input).isFile(),'请指定 .eprj3 文件')
 const files=tree(src)
 ensure(Object.keys(files).filter(f=>f.endsWith('.eprj3')).length===1,'请使用独立工程目录')
 const sourceHash=hash(files)
 const demo=mode==='demo',apply=mode==='apply',mutate=demo||apply
 let old
 if(demo){
   ensure((sourceHash===badgeHash&&['material','rename'].includes(fixture))||(sourceHash===senseHash&&['mcu','connector'].includes(fixture)),'演示仅允许固定版本样板和对应案例')
   intent=example(fixture)
 }else if(apply){
   verify(oldDir)
   old=read(path.join(oldDir,'report.json'))
   checkApproval(old,{...old,sourceHash,project},token)
   intent=old.plan.intent
 }
 const swap=intent?.kind==='swap'&&mode!=='inventory'
 if(mode!=='inventory'&&!swap)validate(intent)
 const dir=createRun(root,mode,src),join=(...p)=>path.join(dir,...p)
 const r={mode,project,sourceHash,started:new Date().toISOString(),status:'FAILED',release:'HOLD',attempted:false,intent}
 console.log('RUN '+dir)
 let a,b,pre,post
 try{
   copyTree(src,join('before'),files)
   copyTree(join('before'),join('candidate'),files)
   const candidate=join('candidate',project)
   r.version=capabilities(dir,mutate)
   session(dir,candidate,gui,call=>{
     if(mode==='inventory'){
       r.docs=call('inventory')
       ensure(r.docs?.length,'无文档')
       r.status='INVENTORY'
       return
     }
     a=call('scan',{ref:intent.ref,donor:intent.donor,sense:swap})
     capture(join('baseline'),a)
     r.before=summary(a);r.baselineHash=baseline(a)
     event(dir,'baseline',r.before)
     if(demo&&!swap){
       r.refusals=[]
       for(const [name,expected] of [['duplicate','DESIGNATOR_TAKEN'],['conflict','FOOTPRINT_CONFLICT']]){
         let reason=''
         try{plan(a,example(name))}catch(e){reason=e.message}
         ensure(reason.startsWith(expected),'负例未按预期拒绝 '+name+' '+reason)
         r.refusals.push({name,reason,intent:example(name),written:false})
         event(dir,'blocked',{name,reason})
       }
     }
     try{r.plan=swap?swapPlan(a,intent,sourceHash):plan(a,intent)}catch(e){r.reason=e.message;r.status='BLOCKED';return}
     r.approval=approval(r)
     event(dir,'dry-run',{changes:r.plan.changes,approval:r.approval})
     if(!mutate){r.status='PREVIEW';return}
     if(apply)checkApproval(old,r,token)
     ensure(hash(tree(src))===sourceHash,'源工程已改变')
     pre=saveExports(join('baseline'),call('export'))
     r.authority=demo?'固定哈希公开样板回归':'命令行提供的计划摘要匹配'
     event(dir,'authorized',{scope:r.authority,ref:intent.ref})
     r.attempted=true
     ensure(call(swap?'swap':'apply',{kind:intent.kind,ref:intent.ref,to:intent.to,donor:intent.donor,spec:r.plan.spec,expected:r.plan.expected})?.written,'写入未确认')
   })
   if(r.attempted){
     const disk=tree(join('candidate'))
     r.changedFiles=Object.keys({...files,...disk}).filter(k=>files[k]!==disk[k])
     ensure(['.esch2','.epcb2'].every(ext=>r.changedFiles.some(k=>k.endsWith(ext))),'工程文件未同步落盘')
     session(dir,candidate,gui,call=>{
       b=call('scan',{ref:intent.kind==='rename'?intent.to:intent.ref,donor:intent.donor,sense:swap})
       capture(join('reopened'),b)
       r.after=summary(b)
       r.comparison=swap?swapReview(a,b,r.plan):review(a,b,r.plan)
       post=saveExports(join('reopened'),call('export'))
       r.exports=checkExports(pre,post,r.plan,b)
       const ref=r.comparison.target.pcb.ref
       r.recheck={...r.comparison.target,bom:post.bom[ref],placement:post.placement[ref]}
       const device=r.recheck.placement?.Device
       r.libraryWarning=!!(device&&device!==r.recheck.bom?.['Manufacturer Part']&&device!==r.plan.spec?.libName)
       if(swap&&(!device||r.libraryWarning))r.exports.errors.push('坐标表器件与换型目标不符')
       event(dir,'reopened',{target:r.comparison.target,unexpected:r.comparison.unexpected.length,errors:r.exports.errors})
     })
     ensure(r.comparison.matched,'存在非预期差异或未完成预期变更')
     ensure(!r.exports.errors.length,r.exports.errors.join(' / '))
     r.status='VERIFIED'
     if(Object.values(r.after.checks).every(c=>c.passed)&&!r.libraryWarning&&!r.after.missingPCB.length&&!r.after.extraPCB.length)r.release='MANUAL_REVIEW'
   }
 }catch(e){r.status='FAILED';r.reason=e.message}
 try{r.originalUnchanged=hash(tree(src))===sourceHash&&hash(tree(join('before')))===sourceHash}catch{r.originalUnchanged=false}
 if(!r.originalUnchanged){r.status='FAILED';r.reason='源目录或快照指纹变化 '+(r.reason||'')}
 if(r.status!=='VERIFIED')r.release='HOLD'
 if(r.status==='FAILED'&&fs.existsSync(join('candidate'))){
   try{fs.renameSync(join('candidate'),join('quarantine'))}
   catch{write(join('DO-NOT-USE.txt'),'此运行失败，禁止使用 candidate。')}
 }
 r.finished=new Date().toISOString()
 event(dir,'result',{status:r.status,release:r.release,reason:r.reason,originalUnchanged:r.originalUnchanged})
 write(join('report.json'),r)
 write(join('report.html'),html(r,b||a))
 seal(dir)
 console.log('REPORT '+join('report.html'))
 if(r.status==='PREVIEW')console.log('APPROVAL '+r.approval)
 return {dir,report:r}
}
