import {projection,delta} from './policy.mjs'
import {hash,ensure} from './io.mjs'
export function normalized(s){
 const a=structuredClone(projection(s))
 for(const c of a.sch)if(!c.ref&&c.props['@Page Name'])for(const field of ['@Update Time','@Create Time','@Update Date','@Create Date'])delete c.props[field]
 function clean(o){
   if(!o||typeof o!=='object')return
   if(o.errorType==='Netlist Error'&&/^err\d+$/.test(o.globalIndex)&&o.objs?.length===1&&o.objs[0]===o.globalIndex){o.globalIndex='err';o.objs=['err']}
   for(const v of Object.values(o))clean(v)
 }
 clean(a.checks)
 return a
}
// Folder-project IDs vary with the temporary location. Only normalize for
// cross-directory approval, never for the same-directory write/readback diff.
export function baseline(s){
 const a=normalized(s)
 const ids=['sch','pcb'].map(k=>a.netlists[k].projectId)
 ensure(ids[0]&&ids[0]===ids[1],'网表所属工程不一致')
 for(const k of ['sch','pcb'])delete a.netlists[k].projectId
 return hash(a)
}
export function approval(report){
 const {sourceHash,plan,project,version,baselineHash}=report
 return hash({sourceHash,plan,project,version:version.header,baselineHash})
}
export function checkApproval(old,next,token){
 ensure(old.status==='PREVIEW'&&old.approval===approval(old)&&token===old.approval,'APPROVAL_INVALID')
 ensure(approval(next)===token,'STALE_PLAN 工程或计划已变化，请重新预览')
}
export function review(a,b,p){
 const x=normalized(a),y=normalized(b),expected=structuredClone(x)
 const {ref,to,kind}=p.intent
 const source=expected.sources.find(v=>v.primitiveId===p.expected.sch.id)
 const set=(props,k,v)=>{props[k]=v}
 for(const side of ['sch','pcb']){
   const c=expected[side].find(v=>v.ref===ref)
   const n=expected.netlists[side].components[p.uid].props
   for(const [k,,v] of p.changes){
     const field={'Supplier Part':'sku','Manufacturer Part':'part',Designator:'ref'}[k]
     if(field)c[field]=v
     else set(c.props,k,v)
     if(k==='Value'&&n.Name===n.Value)n.Name=v
     set(n,k,v)
     set(source.properties,k,v)
   }
 }
 if(kind==='rename')source.designator=to
 const diffs=delta(x,y),unexpected=delta(expected,y)
 const raw=delta(projection(a),projection(b))
 const excluded=raw.filter(d=>!diffs.some(r=>r.path===d.path))
 return {matched:unexpected.length===0&&diffs.length>0,unexpected,diffs,excluded,checksUnchanged:hash(x.checks)===hash(y.checks),
   target: Object.fromEntries(['sch','pcb'].map(k=>{const v=b[k].find(c=>c.id===p.expected[k].id);return [k,{ref:v?.ref,sku:v?.sku,part:v?.part,value:v?.props?.Value,netSku:b.netlists[k].components[p.uid]?.props?.['Supplier Part']}]}))}
}
