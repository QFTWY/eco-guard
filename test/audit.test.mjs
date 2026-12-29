import {test} from 'node:test'
import assert from 'node:assert/strict'
import {audit,records} from '../lib/audit.mjs'

test('跨宿主按厂商去重，首次与复测分开计数',()=>{
 assert.deepEqual(audit(),{providers:10,firstPass:9,everPassed:10,batches:11,correct:54,total:55,verified:10,blocked:1})
})
for(const [field,value,reason] of [
 ['sku','C25744','ENGINEERING_RESULT'],['unexpected',1,'ENGINEERING_RESULT'],
 ['release','PASS','ENGINEERING_RESULT'],['inputHash','wrong','RESPONSE_LINK']
])test('证据复核拒绝不匹配的 '+field,()=>{
 const data=records()
 data[0][field]=value
 assert.throws(()=>audit(data),new RegExp(reason))
})
test('禁止将被拦截的首轮记录标记为已执行',()=>{
 const data=records()
 data.find(r=>r.status==='BLOCKED').run='example'
 assert.throws(()=>audit(data),/BATCH_NOT_BLOCKED/)
})
test('多家模型不共用同一次工程运行',()=>{
 const data=records()
 data[1].run=data[0].run
 assert.throws(()=>audit(data),/DUPLICATE_RUN/)
})
