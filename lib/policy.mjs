import {read,hash,ensure,home} from './io.mjs'
import path from 'node:path'
export const schema=read(path.join(home,'schema/intent.schema.json'))
export const materialKeys=['Value','LCSC Part Name','Description','Datasheet','JLCPCB Part Class']
export const invariants=['只处理单一位号','保留引脚网络、位号之外的身份标识、封装与位置','保留所有非目标器件','禁止新增规则问题','禁止覆盖源工程']
export function validate(intent){
  ensure(intent && typeof intent==='object'&&!Array.isArray(intent),'SCHEMA_OBJECT')
  ensure(Object.keys(intent).length===schema.required.length,'SCHEMA_KEYS')
  for(const key of schema.required){
    const spec=schema.properties[key],v=intent[key]
    ensure(Object.hasOwn(intent,key)&&typeof v==='string'&&v===v.trim()&&
      (!spec.enum||spec.enum.includes(v))&&(!spec.pattern||new RegExp(spec.pattern).test(v))&&
      (!spec.minLength||[...v].length>=spec.minLength)&&(!spec.maxLength||[...v].length<=spec.maxLength),'SCHEMA_'+key)
  }
  const {kind,ref,to,donor}=intent
  if(kind==='rename')ensure(!donor&&/^[A-Z]{1,8}[1-9]\d{0,5}$/.test(to)&&ref.replace(/\d/g,'')===to.replace(/\d/g,'')&&ref!==to,'RENAME_SCOPE')
  if(kind==='material')ensure(donor&&donor!==ref&&/^C[1-9]\d+$/.test(to),'MATERIAL_SCOPE')
  if(kind==='reject')ensure(!donor&&!to,'REJECT_SCOPE')
  return intent
}
export function network(net){
  return Object.fromEntries(Object.entries(net?.pinInfoMap||{}).map(([p,v])=>[p,v.net??null]))
}
export function summary(s){
  const refs=k=>new Set(s[k].map(c=>c.ref).filter(Boolean))
  const a=refs('sch'),b=refs('pcb')
  return {sch:s.sch.filter(c=>c.ref).length,pcb:s.pcb.filter(c=>c.ref).length,pages:s.documents.filter(d=>d.side==='sch').map(d=>d.name),
    missingPCB:[...a].filter(x=>!b.has(x)),extraPCB:[...b].filter(x=>!a.has(x)),
    checks:Object.fromEntries(Object.entries(s.checks).map(([k,v])=>[k,{passed:v.passed,groups:v.details.length,skipped:v.skipped}]))}
}
export function findPair(s,ref){
  const pair={}
  for(const side of ['sch','pcb']){
    const found=s[side].filter(c=>c.ref===ref)
    ensure(found.length===1,(found.length?'DUPLICATE_':'MISSING_')+side.toUpperCase()+' '+ref)
    const c=pair[side]=found[0]
    const row=s.netlists[side].components[c.uid]
    ensure(c.id&&c.uid&&row?.props.Designator===ref,'NETLIST_ID '+ref)
    ensure(c.fp&&row.props.Footprint===c.fp,'FOOTPRINT_UNKNOWN '+ref)
    ensure(c.sku&&c.sku===row.props['Supplier Part']&&c.part&&c.part===row.props['Manufacturer Part'],'BOM_MISMATCH '+ref)
    ensure(c.bom===true&&!c.lock,'LOCKED_OR_EXCLUDED '+ref)
  }
  const {sch:a,pcb:b}=pair
  ensure(a.uid===b.uid&&a.pcb===true,'UID_MISMATCH '+ref)
  ensure(a.fp===b.fp&&a.package&&a.package===b.package,'FOOTPRINT_MISMATCH '+ref)
  ensure(a.sku===b.sku&&a.part===b.part&&a.props.Value===b.props.Value,'BOM_MISMATCH '+ref)
  const pinMap=network(s.netlists.sch.components[a.uid])
  ensure(Object.keys(pinMap).length&&Object.values(pinMap).every(Boolean)&&hash(pinMap)===hash(network(s.netlists.pcb.components[b.uid])),'PIN_NET_MISMATCH '+ref)
  const src=s.sources.find(x=>x.primitiveId===a.id)
  ensure(src?.designator===ref&&src.properties['Supplier Part']===a.sku,'SOURCE_MISMATCH '+ref)
  return pair
}
export function plan(s,intent){
  validate(intent)
  const {ref,kind,to,donor,reason}=intent
  ensure(kind!=='reject','MODEL_REFUSAL '+reason)
  const target=findPair(s,ref)
  const a=target.sch
  const pins=network(s.netlists.sch.components[a.uid])
  const effects=Object.entries(pins).map(([pin,net])=>({pin,net,peers:Object.entries(s.netlists.sch.components)
    .filter(([id,x])=>id!==a.uid&&Object.values(network(x)).includes(net)).map(([,x])=>x.props.Designator).sort()}))
  let peer
  if(kind==='rename'){
    ensure(![...s.sch,...s.pcb].some(c=>c.ref===to),'DESIGNATOR_TAKEN '+to)
  }else{
    const matches=s.sch.filter(c=>c.ref===donor)
    if(matches.length===1&&matches[0].fp&&matches[0].fp!==a.fp)throw Error('FOOTPRINT_CONFLICT')
    peer=findPair(s,donor)
    ensure(peer.sch.fp===a.fp&&peer.sch.package===a.package,'FOOTPRINT_CONFLICT')
    ensure(hash(Object.keys(pins).sort())===hash(Object.keys(network(s.netlists.sch.components[peer.sch.uid])).sort()),'PIN_CONFLICT')
    ensure(/^R\d+$/.test(ref)&&/^R\d+$/.test(donor)&&Object.keys(pins).sort().join()==='1,2'&&/^R\d{4}$/.test(a.package),'REQUIRES_DATASHEET_REVIEW')
    for(const side of ['sch','pcb']){
      const x=target[side],y=peer[side]
      ensure(x.sku!==to&&y.sku===to&&x.maker&&x.maker===y.maker&&x.supplier==='LCSC'&&y.supplier==='LCSC','SUPPLIER_CONFLICT')
      for(const k of ['Type','Tolerance','Power(Watts)','Voltage-Supply(Max)','Temperature Coefficient','Operating Temperature','Supplier Footprint']){
        ensure(x.props[k]&&x.props[k]===y.props[k],'RATING_CONFLICT '+k)
      }
      for(const k of materialKeys)ensure(typeof y.props[k]==='string'&&y.props[k].length,'MISSING_FIELD '+k)
    }
  }
  const changes=kind==='rename'?[['Designator',ref,to]]:[['Supplier Part',a.sku,to],['Manufacturer Part',a.part,peer.sch.part],
    ...materialKeys.map(k=>[k,a.props[k],peer.sch.props[k]])].filter(([,x,y])=>x!==y)
  return {intent,changes,effects,uid:a.uid,footprint:a.package,page:s.documents.find(d=>d.id===a.page)?.name,
    invariants,risks:[...(kind==='material'?['仅更新实例物料字段，器件库绑定不变。须复核库同步、阻值变化、电路功能与采购可用性。']:[]),
    ...Object.entries(s.checks).filter(([,v])=>!v.passed).map(([k])=>k.toUpperCase()+' 基线严格检查未通过，禁止制造放行。')],
    expected:Object.fromEntries(Object.entries(target).map(([k,c])=>[k,{page:c.page,id:c.id,uid:c.uid,sku:c.sku,fp:c.fp}]))}
}
export const sortRows=rows=>[...rows].sort((a,b)=>(a.page+':'+a.id).localeCompare(b.page+':'+b.id))
export function projection(s){
  return {sch:sortRows(s.sch),pcb:sortRows(s.pcb),documents:s.documents,netlists:s.netlists,
    sources:[...s.sources].sort((a,b)=>a.primitiveId.localeCompare(b.primitiveId)),checks:s.checks}
}
export function delta(a,b,key='',items=[]){
  if(a===b)return items
  if(a&&b&&typeof a==='object'&&typeof b==='object'&&Array.isArray(a)===Array.isArray(b)){
    for(const k of new Set([...Object.keys(a),...Object.keys(b)]))delta(a[k],b[k],key+'/'+k,items)
  }else items.push({path:key,from:a,to:b})
  return items
}
