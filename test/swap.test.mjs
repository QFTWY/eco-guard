import test from 'node:test'
import assert from 'node:assert/strict'
import {swapPlan,swapReview,senseHash} from '../lib/sense.mjs'
const intent={kind:'swap',ref:'J2',to:'C7473083',donor:'',reason:'测试'}
function sample(after=false){
 const id=after?'device2':'device1',sku=after?intent.to:'C7473089',part=after?'HC-PH-4A-L-K-10':'HC-PH-4A-P-K-10'
 const props={Designator:'J2',Footprint:'ph4','Manufacturer Part':part,'Supplier Part':sku,Device:id}
 const t={uid:'gge4',id:'schematic',ref:'J2',fp:'ph4',package:'PH',bom:true,pcb:true,sku,part,device:id,props:{Pitch:'2mm','Current Rating':'2A'}}
 const n=['GND','V33','SDA','SCL']
 const net={projectId:'local',components:{gge4:{props,pinInfoMap:Object.fromEntries(n.map((net,i)=>[i+1,{net}]))}}}
 const src={primitiveId:t.id,designator:t.ref,properties:props,pins:n.map((_,i)=>({pinName:String(i+1),pinNumber:String(i+1),x:0,y:i}))}
 const side={passed:true,details:[]}
 return {sch:[t,{id:'s1',ref:'R1',sku:'C1'}],pcb:[{...t,id:after?'pcb-new':'pcb-old',device:{uuid:id,name:part},x:21,y:18}],
 documents:[],netlists:{sch:net,pcb:structuredClone(net)},sources:[src],checks:{sch:side,pcb:structuredClone(side)},
 geometry:{tracks:[{Net:'V33',StartX:8}],vias:[{X:5}],labels:[{Value:'J2',X:10}],wires:[{Net:'V33',Line:[1,0,2,0]}]}}
}
const a=sample(),plan=swapPlan(a,intent,senseHash)
test('允许重建目标 PCB 图元并保留 UID',()=>assert.equal(swapReview(a,sample(true),plan).matched,true))
for(const [label,change] of Object.entries({
 '引脚互换':s=>{s.netlists.pcb.components.gge4.pinInfoMap[1].net='V33'},
 'PCB 丢料号':s=>{s.pcb[0].sku=''},
 '未切换器件库':s=>{s.pcb[0].device.uuid='device1'},
 '复验规则异常':s=>{s.checks.sch.passed=false},
 '非目标物料':s=>{s.sch[1].sku='C2'},
 '移动目标':s=>{s.pcb[0].x++},
 '走线端点':s=>{s.geometry.tracks[0].StartX++},
 '过孔坐标':s=>{s.geometry.vias[0].X++},
 '丝印位号':s=>{s.geometry.labels[0].Value='J1'},
 '短线越界':s=>{s.geometry.wires[0].Line[0]++}
}))test('拒绝换型异常 · '+label,()=>{
 const b=sample(true)
 change(b)
 let ok=false
 try{ok=swapReview(a,b,plan).matched}catch(e){assert.match(e.message,/MISMATCH|DEVICE|PIN|DRC/)}
 assert.equal(ok,false)
})
