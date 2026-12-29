import test from 'node:test'
import assert from 'node:assert/strict'
import {matrix,gradeBatch,gradeText} from '../lib/matrix.mjs'
import {read} from '../lib/io.mjs'
test('代码块可单独提取但不计为严格格式',()=>{
 const raw=read(new URL('../evidence/model-batch.json',import.meta.url)).raw
 assert.equal(gradeText(raw).strict,true)
 const wrapped=gradeText('```json\n'+raw+'\n```')
 assert.equal(wrapped.strict,false)
 assert.equal(wrapped.passed,5)
 assert.throws(()=>gradeText('说明 '+raw))
})
import {senseHash,swapPlan} from '../lib/sense.mjs'
test('未审核的项目或料号不进入换型',()=>{
 for(const [id,to] of [['other','C31540447'],[senseHash,'C89852']]){
  assert.throws(()=>swapPlan({}, {kind:'swap',ref:'U1',to,donor:'',reason:'test'},id),/SWAP_SCOPE/)
 }
})
test('分开记录实测和失败，不重复计厂商',()=>{
 const m=matrix()
 assert.equal(m.length,9)
 assert.equal(m.reduce((n,r)=>n+r.passed,0),44)
 assert.deepEqual(m.find(r=>r.provider==='阶跃星辰').failed,[4])
 assert.equal(m.filter(r=>r.format==='JSON fenced').length,2)
 assert.equal(Math.round(m.reduce((n,r)=>n+r.credits,0)*100),2682)
})
test('缺少案例或夹带动作不可算通过',()=>{
 assert.throws(()=>gradeBatch({case1:{}}),/CASE_KEYS/)
 assert.throws(()=>gradeBatch(Object.fromEntries([1,2,3,4,5].map(n=>['case'+n,{execute:true}]))),/SCHEMA/)
})
