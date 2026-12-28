import {hash,ensure} from './io.mjs'
// This is a comparison of supplied engineering evidence, never a library search.
export function compareSpec(record) {
 const {original:a,candidate:b,rails,functions}=record
 ensure(a&&b&&Array.isArray(rails)&&rails.length&&Array.isArray(functions),'规格证据缺失')
 const issues=[]
 for(const spec of [a,b]){
   ensure(['mpn','sku','source','footprint'].every(k=>typeof spec[k]==='string'&&spec[k].trim()),'需要型号、料号、依据和封装')
   ensure(Array.isArray(spec.sizeMM)&&spec.sizeMM.length===3&&spec.sizeMM.every(v=>Number.isFinite(v)&&v>0),'需要长宽高')
   ensure(Array.isArray(spec.pins)&&spec.pins.length&&spec.pins.every(p=>p&&['number','role','domain'].every(k=>typeof p[k]==='string'&&p[k].trim())),'缺少逐脚语义')
   ensure(new Set(spec.pins.map(p=>p.number)).size===spec.pins.length,'引脚号重复')
   ensure(Array.isArray(spec.features)&&spec.domains&&typeof spec.domains==='object','功能或电压域未提供')
   if(spec.stockApproved!==true)issues.push(spec.sku+' 未确认采购')
   for(const f of functions)if(!spec.features.includes(f))issues.push(spec.mpn+' 缺少 '+f)
   for(const {name,volts} of rails){
     const range=spec.domains[name]
     if(!name||!Number.isFinite(volts)||!Array.isArray(range)||range.length!==2||!range.every(Number.isFinite)||range[0]>volts||range[1]<volts)issues.push(spec.mpn+' 电压域冲突 '+name)
   }
   for(const pin of spec.pins)if(!['NC','GND'].includes(pin.domain)&&!rails.some(r=>r.name===pin.domain))issues.push('缺少引脚电压域 '+pin.domain)
 }
 if(a.footprint!==b.footprint||hash(a.sizeMM)!==hash(b.sizeMM))issues.push('封装或尺寸不同')
 const map=s=>new Map(s.pins.map(p=>[p.number,[p.role,p.domain]]))
 const left=map(a),right=map(b)
 for(const n of new Set([...left.keys(),...right.keys()]))if(JSON.stringify(left.get(n))!==JSON.stringify(right.get(n)))issues.push('引脚映射冲突 '+n)
 return {status:issues.length?'BLOCKED':'REVIEW',issues,writeAllowed:false,evidenceHash:hash(record),note:'仅对输入规格做静态比对。未验证数据手册真伪、驱动、时序或机械装配。'}
}
