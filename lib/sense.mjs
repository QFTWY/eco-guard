import {ensure,hash} from './io.mjs'
import {findPair,network,delta} from './policy.mjs'
import {normalized} from './verify.mjs'
export const senseHash='cd34cfb8ee71b969beebed39df613eaf794b026d3f25edf33c8beebcf8deacac'
const specs={
 U1:{sku:'C2057248',to:'C31540447',part:'ATTINY85-20SU',libName:'ATTINY85-20SU_C31540447',fp:'6d483e710cad491795538023d8895be1',
 roles:['PB5','PB3','PB4','GND','PB0','PB1','PB2','VCC'],nets:['RST','PB3','PB4','GND','SDA','MISO','SCL','V33'],wires:{"1":{"line":[195,400,150,400],"net":"RST","primitiveId":"6b1cc177dc28f17c"},"2":{"line":[195,390,150,390],"net":"PB3","primitiveId":"a616b3b332e8f672"},"3":{"line":[195,380,150,380],"net":"PB4","primitiveId":"f5248f7491c6a293"},"4":{"line":[195,370,150,370],"net":"GND","primitiveId":"692fd29c4d350d0f"},"5":{"line":[765,370,810,370],"net":"SDA","primitiveId":"aac9a867bba56832"},"6":{"line":[765,380,810,380],"net":"MISO","primitiveId":"7e49b7102c923d59"},"7":{"line":[765,390,810,390],"net":"SCL","primitiveId":"155571ef8e2a546a"},"8":{"line":[765,400,810,400],"net":"V33","primitiveId":"3680ecb4eebb7ae2"}}},
 J2:{sku:'C7473089',to:'C7473083',part:'HC-PH-4A-L-K-10',libName:'HC-PH-4A-L-K-10',fp:'46e21cd0159a4c3aa29c9ee9e4fe2660',
 roles:['1','2','3','4'],nets:['GND','V33','SDA','SCL'],wires:{}}
}
function check(s,ref,spec,after){
 const pair=findPair(s,ref),{sch,pcb}=pair
 const id=sch.device
 ensure(id&&id===pcb.device?.uuid&&sch.sku===(after?spec.to:spec.sku),'DEVICE_BINDING')
 for(const k of ['sch','pcb']){
   const net=s.netlists[k].components[sch.uid]
   ensure(net.props.Device===id&&s.checks[k].passed&&s.checks[k].details.length===0,'DEVICE_OR_DRC '+k)
   const pins=network(net)
   ensure(Object.keys(pins).length===spec.nets.length&&spec.nets.every((n,i)=>n===pins[i+1]),'PIN_CONFLICT '+k)
 }
 const src=s.sources.find(p=>p.designator===ref)
 ensure(src.properties.Device===id&&src.pins.length===spec.roles.length&&spec.roles.every((name,i)=>
   src.pins.find(p=>p.pinNumber===String(i+1))?.pinName.split(/[^A-Z0-9]+/).includes(name)),'SOURCE_PINS')
 if(after){
   ensure(pcb.device.name===spec.libName&&sch.part===spec.part,'PART_MISMATCH')
   if(ref==='U1')ensure(sch.props['Voltage - Supply']==='2.7V~5.5V','VOLTAGE_CONFLICT')
   if(ref==='J2')ensure(sch.props.Pitch==='2mm'&&sch.props['Current Rating']==='2A','CONNECTOR_RATING')
 }
 return pair
}
export function swapPlan(s,intent,sourceHash){
 const {ref,to}=intent,spec=Object.hasOwn(specs,ref)&&specs[ref]
 ensure(sourceHash===senseHash&&spec&&to===spec.to&&intent.kind==='swap'&&intent.donor===''&&typeof intent.reason==='string','SWAP_SCOPE')
 const pair=check(s,ref,spec,false),a=pair.sch
 const effects=spec.nets.map((net,i)=>({pin:String(i+1),net,peers:Object.values(s.netlists.sch.components).filter(c=>c.props.Designator!==ref&&Object.values(network(c)).includes(net)).map(c=>c.props.Designator).sort()}))
 return {intent,spec,uid:a.uid,geometryHash:hash(s.geometry),page:'P1',footprint:a.package,effects,expected:Object.fromEntries(Object.entries(pair).map(([k,c])=>[k,{page:c.page,id:c.id,uid:c.uid,sku:c.sku,fp:c.fp}])),
 changes:[['Supplier Part',a.sku,to],['Manufacturer Part',a.part,spec.part],['库器件',a.device,spec.libName],...(ref==='U1'?[['原理图 8 根短线','左右各 4 根','仅引脚端向内延长 5 单位']]:[])],
 risks:['仅限 Sense8 Rev B 原始副本。原生 PCB 全量同步可重建目标图元，必须重开核查。',ref==='U1'?'3.3 V，按 1 MHz 评估。须复核熔丝、固件、烧录签名和掉电行为。':'须复核配对线束、极性和机械干涉。']}
}
export function swapReview(a,b,p){
 const {ref}=p.intent
 const pair=check(b,ref,p.spec,true)
 const x=normalized(a),y=normalized(b)
 for(const s of [x,y])s.pcb.sort((l,r)=>l.uid.localeCompare(r.uid))
 const diffs=delta(x,y),unexpected=[]
 const geo=structuredClone(a.geometry)
 ensure(hash(geo)===p.geometryHash,'GEOMETRY_BASELINE')
 for(const [n,w] of Object.entries(p.spec.wires)){
    const match=geo.wires.filter(c=>c.Net===w.net&&hash(c.Line)===hash(w.line))
    ensure(match.length===1,'WIRE_SCOPE')
    match[0].Line[0]+=+n<=4?5:-5
 }
 geo.wires.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))
 unexpected.push(...delta(geo,b.geometry,'/geometry'))
 diffs.push(...delta(a.geometry,b.geometry,'/geometry'))
 for(const side of ['sch','pcb']){
   for(const s of [x,y]){
     const row=s[side].find(v=>v.ref===ref)
     if(side==='pcb')delete row.id
     for(const key of ['name','part','sku','device','props'])delete row[key]
     const n=s.netlists[side].components[p.uid]
     delete n.props
     for(const pin of Object.values(n.pinInfoMap))delete pin.name
   }
 }
 const before=x.sources.find(v=>v.designator===ref),after=y.sources.find(v=>v.designator===ref)
 for(const s of [before,after]){
   delete s.subPartName
   delete s.properties
   for(const pin of s.pins)delete pin.pinName
 }
 if(ref==='U1')for(const pin of before.pins)pin.x+=+pin.pinNumber<=4?5:-5
 unexpected.push(...delta(x,y))
 ensure(pair.sch.device!==a.sch.find(c=>c.ref===ref).device,'DEVICE_NOT_REPLACED')
 return {matched:!unexpected.length&&diffs.length>0,unexpected,diffs,excluded:[],checksUnchanged:hash(a.checks)===hash(b.checks),
 target:Object.fromEntries(Object.entries(pair).map(([k,c])=>[k,{ref,part:c.part,sku:c.sku,netSku:b.netlists[k].components[c.uid].props['Supplier Part'],device:b.netlists[k].components[c.uid].props.Device}]))}
}
