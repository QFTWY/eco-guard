import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {plan,validate} from '../lib/policy.mjs'
import {approval,checkApproval,review} from '../lib/verify.mjs'
import {verify,write,read,hash,tree,restore,seal} from '../lib/io.mjs'
import {checkExports,gerberIndex} from '../lib/exports.mjs'
import {html} from '../lib/report.mjs'
import {baseline} from '../lib/verify.mjs'
import {compareSpec} from '../lib/spec.mjs'
test('规格通过仍须人工确认',()=>assert.equal(compareSpec(read(new URL('../examples/pins.json',import.meta.url))).writeAllowed,false))
test('相同封装但信号交换必须拒绝',()=>assert.equal(compareSpec(read(new URL('../examples/pins-conflict.json',import.meta.url))).status,'BLOCKED'))
test('电压冲突必须拒绝',()=>{const v=read(new URL('../examples/pins.json',import.meta.url));v.rails[0].volts=5;assert.equal(compareSpec(v).status,'BLOCKED')})
test('跨目录审批保留同源检查',()=>{const x=make();x.netlists.sch.projectId=x.netlists.pcb.projectId='a';const h=baseline(x);x.netlists.sch.projectId='b';assert.throws(()=>baseline(x));x.netlists.pcb.projectId='b';assert.equal(baseline(x),h);x.sch[0].x++;assert.notEqual(baseline(x),h)})
const intent={kind:'material',ref:'R7',to:'C25900',donor:'R3',reason:'测试审计'}
function make(){
 const rows=['R7','R3'].map((ref,i)=>({ref,id:'id'+i,uid:'u'+i,page:'p',fp:'fp',package:'R0402',part:'mpn'+i,sku:i?'C25900':'C25744',supplier:'LCSC',maker:'M',bom:true,pcb:true,x:i,y:4,
  props:{Value:i?'4.7kΩ':'10kΩ',Type:'厚膜',Tolerance:'1%','Power(Watts)':'62.5mW','Voltage-Supply(Max)':'50V','Temperature Coefficient':'100','Operating Temperature':'-55...155','Supplier Footprint':'0402','LCSC Part Name':'part'+i,Description:'D'+i,Datasheet:'s'+i,'JLCPCB Part Class':'basic'}}))
 const net={components:Object.fromEntries(rows.map(c=>[c.uid,{props:{...c.props,Designator:c.ref,Footprint:c.fp,'Manufacturer Part':c.part,'Supplier Part':c.sku},pinInfoMap:{1:{net:'3V3'},2:{net:'N'+c.ref}}}]))}
 return {sch:rows,pcb:structuredClone(rows),documents:[{id:'p',name:'P1'}],netlists:{sch:net,pcb:structuredClone(net)},checks:{sch:{passed:true,details:[]},pcb:{passed:true,details:[]}},sources:rows.map(c=>({primitiveId:c.id,designator:c.ref,properties:structuredClone(net.components[c.uid].props)}))}
}
function changed(a){
 const b=structuredClone(a)
 for(const k of ['sch','pcb']){
  const [t,p]=b[k]
  t.sku=p.sku;t.part=p.part;t.props=structuredClone(p.props)
  const n=b.netlists[k].components
  n.u0.props={...n.u1.props,Designator:'R7'}
 }
 b.sources[0].properties=structuredClone(b.netlists.sch.components.u0.props)
 return b
}
test('同封装物料同步并追踪同网位号',()=>{const a=make(),p=plan(a,intent);assert.deepEqual(p.effects[0].peers,['R3']);assert.ok(review(a,changed(a),p).matched)})
for(const [name,change,error] of [
 ['封装冲突',a=>a.sch[1].fp='big',/FOOTPRINT/],
 ['PCB 缺失',a=>a.pcb=[],/MISSING_PCB/],
 ['网络错接',a=>a.netlists.pcb.components.u0.pinInfoMap[1].net='GND',/PIN_NET/],
 ['额定电压不同',a=>a.sch[1].props['Voltage-Supply(Max)']='16V',/RATING/],
 ['位号重复',a=>a.pcb.push(a.pcb[0]),/DUPLICATE/],
 ['料号空白',a=>a.pcb[0].sku='',/BOM_MISMATCH/],
 ['锁定',a=>a.pcb[0].lock=true,/LOCKED/],
 ['来源不一致',a=>a.sources[0].properties['Supplier Part']='stale',/SOURCE/]
])test(name,()=>{const a=make();change(a);assert.throws(()=>plan(a,intent),error)})
for(const [name,change] of [
 ['写后 PCB 料号丢失',b=>b.pcb[0].sku=''],
 ['改错坐标',b=>b.pcb[1].x++],
 ['目标额外修改',b=>b.sch[0].fp='big'],
 ['新 DRC 问题',b=>b.checks.pcb.details.push({error:'new'})],
 ['网表单侧未更新',b=>b.netlists.pcb.components.u0.props['Supplier Part']='C25744']
])test(name,()=>{const a=make(),b=changed(a);change(b);assert.equal(review(a,b,plan(a,intent)).matched,false)})
test('禁止模型添加工具调用或授权',()=>assert.throws(()=>validate({...intent,apply:true})))
test('阻止模型拒绝后写入',()=>assert.throws(()=>plan(make(),{...intent,kind:'reject',to:'',donor:''}),/REFUSAL/))
test('冲突位号不能写入',()=>assert.throws(()=>plan(make(),{...intent,kind:'rename',donor:'',to:'R3'}),/TAKEN/))
test('审批绑定源、基线、版本和计划',()=>{
 const r={status:'PREVIEW',project:'a',sourceHash:'x',version:{header:'1'},plan:intent,baselineHash:'y'}
 r.approval=approval(r)
 checkApproval(r,r,r.approval)
 for(const key of ['sourceHash','baselineHash','project','plan'])assert.throws(()=>checkApproval(r,{...r,[key]:'evil'},r.approval))
 assert.throws(()=>checkApproval(r,r,''))
})
test('导出 BOM 不允许空供应商料号',()=>{
 const a=make(),p=plan(a,intent),m={bom:{R7:{Value:'4.7kΩ','Manufacturer Part':'mpn1','Supplier Part':''}},placement:{R7:{}},gerber:[]}
 assert.ok(checkExports(m,m,p,changed(a)).errors.includes('BOM 物料不符'))
})
test('损坏 ZIP 拦截',()=>assert.throws(()=>gerberIndex(Buffer.from('fake'))))
test('拒绝篡改且回滚不覆盖已有文件',()=>{
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'eco-guard-')),run=path.join(d,'run'),b=path.join(run,'before')
 fs.mkdirSync(b,{recursive:true});write(path.join(b,'a'),'abc')
 write(path.join(run,'report.json'),{sourceHash:hash(tree(b))});seal(run)
 const restored=path.join(d,'restored')
 assert.equal(restore(run,restored),hash(tree(b)))
 assert.throws(()=>restore(run,restored))
 fs.appendFileSync(path.join(b,'a'),'X')
 assert.throws(()=>verify(run))
})
test('外部文案转义',()=>assert.ok(!html({status:'FAILED',reason:'<script>alert(1)</script>'}).includes('<script>')))
